use futures_util::future::{AbortHandle, Abortable};
use semver::Version;
use serde::{Deserialize, Serialize};
use std::{sync::Mutex, time::Duration};
use tauri::Manager;
use tauri::{ipc::Channel, AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

const RELEASES: &str = "https://api.github.com/repos/Tencent/cherry-markdown/releases";
const TAG: &str = "@cherry-markdown/client@";

pub fn enabled(app: &AppHandle) -> bool {
    cfg!(all(feature = "client-updates", not(debug_assertions)))
        && app.config().plugins.0.contains_key("updater")
}

#[tauri::command]
pub fn update_mode(app: AppHandle) -> &'static str {
    if !enabled(&app) {
        return "disabled";
    }
    // 不跨安装方式覆盖 MSI / DEB。
    #[cfg(windows)]
    if !std::env::current_exe().is_ok_and(|exe| exe.with_file_name("uninstall.exe").is_file()) {
        return "manual";
    }
    #[cfg(target_os = "linux")]
    if std::env::var_os("APPIMAGE").is_none() {
        return "manual";
    }
    "automatic"
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    prerelease: bool,
    draft: bool,
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    state: String,
    size: u64,
    browser_download_url: String,
}

fn candidate(release: Release) -> Option<(Version, String)> {
    let version = Version::parse(release.tag_name.strip_prefix(TAG)?).ok()?;
    if release.draft || release.prerelease || !version.pre.is_empty() {
        return None;
    }
    let asset = release
        .assets
        .into_iter()
        .find(|a| a.name == "latest.json" && a.state == "uploaded" && a.size > 0)?;
    Some((version, asset.browser_download_url))
}

#[derive(Serialize)]
pub struct Offer {
    version: String,
    notes: Option<String>,
}

#[derive(Default)]
pub struct Pending {
    package: Mutex<Option<(Update, Option<Vec<u8>>)>>,
    request: Mutex<Option<AbortHandle>>,
}

#[tauri::command]
pub fn cancel_update(state: State<Pending>) {
    if let Some(handle) = state.request.lock().unwrap().take() {
        handle.abort();
    }
}

#[tauri::command]
pub fn discard_update(state: State<Pending>) {
    state.package.lock().unwrap().take();
}

impl Pending {
    async fn run<T>(
        &self,
        task: impl std::future::Future<Output = Result<T, String>>,
    ) -> Result<T, String> {
        let (handle, registration) = AbortHandle::new_pair();
        {
            let mut current = self.request.lock().unwrap();
            if current.is_some() {
                return Err("busy".into());
            }
            *current = Some(handle);
        }
        let result = Abortable::new(task, registration).await;
        self.request.lock().unwrap().take();
        result.map_err(|_| "cancelled".to_string())?
    }
}

#[derive(Serialize, Deserialize)]
struct Cache {
    page: u32,
    etag: String,
    version: String,
    url: String,
}

fn network_error(error: reqwest::Error) -> String {
    if error.is_timeout() {
        "timeout"
    } else if error.is_decode() {
        "manifest"
    } else {
        "network"
    }
    .into()
}

async fn latest_release(app: &AppHandle) -> Result<(Version, String), String> {
    let path = app
        .path()
        .app_cache_dir()
        .ok()
        .map(|dir| dir.join("client-release.json"));
    let cache = path
        .as_ref()
        .and_then(|p| std::fs::read(p).ok())
        .and_then(|bytes| serde_json::from_slice::<Cache>(&bytes).ok())
        .filter(|c| {
            c.url
                .starts_with("https://github.com/Tencent/cherry-markdown/releases/download/")
                && !c.etag.is_empty()
        });
    let client = reqwest::Client::builder()
        .user_agent("Cherry-Markdown-Client")
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(network_error)?;
    // 同仓库还有其他包。只有本页没有完整客户端版本时才继续向前查找。
    for page in 1u32.. {
        let mut request = client
            .get(RELEASES)
            .query(&[("per_page", 100), ("page", page)]);
        let previous = cache.as_ref().filter(|c| c.page == page);
        if let Some(c) = previous {
            request = request.header(reqwest::header::IF_NONE_MATCH, &c.etag);
        }
        let response = request.send().await.map_err(network_error)?;
        match response.status().as_u16() {
            304 => {
                let c = previous.ok_or("manifest")?;
                return Ok((
                    Version::parse(&c.version).map_err(|_| "manifest")?,
                    c.url.clone(),
                ));
            }
            403 | 429 => return Err("rate".into()),
            _ => {}
        }
        let etag = response
            .headers()
            .get(reqwest::header::ETAG)
            .and_then(|s| s.to_str().ok())
            .unwrap_or_default()
            .to_owned();
        let releases = response
            .error_for_status()
            .map_err(network_error)?
            .json::<Vec<Release>>()
            .await
            .map_err(network_error)?;
        let last = releases.len() < 100;
        if let Some((version, url)) = releases
            .into_iter()
            .filter_map(candidate)
            .max_by(|a, b| a.0.cmp(&b.0))
        {
            if let Some(file) = &path {
                let entry = Cache {
                    page,
                    etag,
                    version: version.to_string(),
                    url: url.clone(),
                };
                if let (Some(dir), Ok(bytes)) = (file.parent(), serde_json::to_vec(&entry)) {
                    let _ = std::fs::create_dir_all(dir).and_then(|_| std::fs::write(file, bytes));
                }
            }
            return Ok((version, url));
        }
        if last {
            break;
        }
    }
    Err("manifest".into())
}

async fn find_update(app: &AppHandle) -> Result<Option<Update>, String> {
    let (version, url) = latest_release(app).await?;
    if version <= app.package_info().version {
        return Ok(None);
    }
    let updater = app
        .updater_builder()
        .endpoints(vec![url.parse().map_err(|_| "manifest")?])
        .map_err(|_| "manifest")?
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|_| "manifest")?;
    let mut update = updater
        .check()
        .await
        .map_err(|_| "manifest")?
        .ok_or("manifest")?;
    if update.version != version.to_string() {
        return Err("manifest".into());
    }
    update.timeout = Some(Duration::from_secs(600));
    Ok(Some(update))
}

#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    state: State<'_, Pending>,
) -> Result<Option<Offer>, String> {
    if !enabled(&app) {
        return Err("Updater disabled".into());
    }
    state.package.lock().unwrap().take();
    let found = state
        .run(async {
            tokio::time::timeout(Duration::from_secs(30), find_update(&app))
                .await
                .map_err(|_| "timeout")?
        })
        .await?;
    let Some(update) = found else {
        return Ok(None);
    };
    let offer = Offer {
        version: update.version.clone(),
        notes: update.body.clone(),
    };
    *state.package.lock().unwrap() = Some((update, None));
    Ok(Some(offer))
}

#[tauri::command]
pub async fn download_update(
    app: AppHandle,
    state: State<'_, Pending>,
    progress: Channel<(u64, Option<u64>)>,
) -> Result<(), String> {
    if update_mode(app) != "automatic" {
        return Err("Manual installation required".into());
    }
    let (update, downloaded) = state
        .package
        .lock()
        .unwrap()
        .take()
        .ok_or("Missing update")?;
    // 保存被取消后重试时复用同一份已验签的下载。
    if downloaded.is_some() {
        *state.package.lock().unwrap() = Some((update, downloaded));
        return Ok(());
    }
    let mut received = 0;
    let mut reported = 0;
    let bytes = state
        .run(async {
            update
                .download(
                    |size, total| {
                        received += size as u64;
                        if received - reported >= 131072 || total == Some(received) {
                            let _ = progress.send((received, total));
                            reported = received;
                        }
                    },
                    || {},
                )
                .await
                .map_err(|e| e.to_string())
        })
        .await?;
    *state.package.lock().unwrap() = Some((update, Some(bytes)));
    Ok(())
}

#[tauri::command]
pub async fn install_update(app: AppHandle, state: State<'_, Pending>) -> Result<(), String> {
    let Some((update, Some(bytes))) = state.package.lock().unwrap().take() else {
        return Err("Missing verified download".into());
    };
    update.install(bytes).map_err(|e| e.to_string())?;
    app.restart()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cancellation_drops_the_transfer_and_allows_retry() {
        use futures_util::FutureExt;
        let pending = Pending::default();
        let operation = pending.run(std::future::pending::<Result<(), String>>());
        let mut task = Box::pin(operation);
        assert!(task.as_mut().now_or_never().is_none());
        pending.request.lock().unwrap().as_ref().unwrap().abort();
        assert_eq!(task.now_or_never(), Some(Err("cancelled".into())));
        assert_eq!(pending.run(async { Ok(1) }).now_or_never(), Some(Ok(1)));
    }

    #[test]
    fn only_stable_client_releases_with_manifest() {
        let release = |tag: &str| Release {
            tag_name: tag.into(),
            prerelease: false,
            draft: false,
            assets: vec![Asset {
                name: "latest.json".into(),
                state: "uploaded".into(),
                size: 10,
                browser_download_url: "url".into(),
            }],
        };
        let tag = "@cherry-markdown/client@0.10.0";
        let mut incomplete = release(tag);
        incomplete.assets[0].state = "starter".into();
        assert!(candidate(incomplete).is_none());
        let mut empty = release(tag);
        empty.assets[0].size = 0;
        assert!(candidate(empty).is_none());
        assert_eq!(candidate(release(tag)).unwrap().0, Version::new(0, 10, 0));
        assert!(candidate(release("cherry-markdown@1.0.0")).is_none());
        assert!(candidate(release("@cherry-markdown/client@1.0.0-beta.1")).is_none());
        assert!(candidate(Release {
            assets: vec![],
            ..release(tag)
        })
        .is_none());
        assert!(candidate(Release {
            draft: true,
            ..release(tag)
        })
        .is_none());
        assert!(candidate(Release {
            prerelease: true,
            ..release(tag)
        })
        .is_none());
    }
}

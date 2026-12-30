use keyring::{Entry, Error};
use reqwest::{header::HeaderValue, Url};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

const SERVICE: &str = "com.cherry-markdown.app.ai";
pub const VAULT_ERROR: &str = "credential_unavailable";
pub const MISSING: &str = "credential_missing";
pub type Secret = Zeroizing<String>;

#[derive(Deserialize)]
pub struct Service {
    pub protocol: String,
    pub endpoint: String,
    #[serde(default)]
    pub exact: bool,
}

impl Service {
    // Resolve the URL here and use that same URL to scope the credential.
    // A modified settings file cannot bind a saved key to a new provider.
    fn target(&self) -> Result<Url, &'static str> {
        let invalid = "invalid_endpoint";
        let url = Url::parse(&self.endpoint).map_err(|_| invalid)?;
        let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
        if !url.has_host()
            || !url.username().is_empty()
            || url.password().is_some()
            || url.query().is_some()
            || url.fragment().is_some()
            || !(url.scheme() == "https" || (url.scheme() == "http" && local))
        {
            return Err(invalid);
        }
        let base = url.as_str().trim_end_matches('/');
        let suffix = match self.protocol.as_str() {
            "openai" if self.exact => return Ok(url),
            "openai" => "/chat/completions",
            "anthropic" => "/messages",
            "gemini" => "/models/",
            "tokenhub" if base == "https://tokenhub.tencentmaas.com/v1" => "/chat/completions",
            _ => return Err(invalid),
        };
        if base.ends_with(suffix) {
            return Ok(url);
        }
        Url::parse(&format!("{base}{suffix}")).map_err(|_| invalid)
    }

    pub fn models_url(&self) -> Result<Url, &'static str> {
        let url = self.target()?;
        let suffix = match self.protocol.as_str() {
            "gemini" => "/models",
            "anthropic" => "/messages",
            _ => "/chat/completions",
        };
        let base = url
            .as_str()
            .trim_end_matches('/')
            .strip_suffix(suffix)
            .ok_or("invalid_endpoint")?;
        Url::parse(&format!("{base}/models")).map_err(|_| "invalid_endpoint")
    }

    pub fn destination(&self, model: &str) -> Result<Url, &'static str> {
        let url = self.target()?;
        if self.protocol != "gemini" {
            return Ok(url);
        }
        if model.is_empty()
            || !model
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"-._".contains(&c))
        {
            return Err("invalid_model");
        }
        url.join(&format!("./{model}:generateContent"))
            .map_err(|_| "invalid_model")
    }

    fn account(&self) -> Result<String, &'static str> {
        let target = self.target()?;
        let hash = Sha256::digest(target.as_str().as_bytes());
        Ok(format!("{}-{hash:x}", self.protocol))
    }

    fn entry(&self) -> Result<Entry, &'static str> {
        Entry::new(SERVICE, &self.account()?).map_err(|_| VAULT_ERROR)
    }

    pub fn load(&self) -> Result<Secret, &'static str> {
        read(&self.entry()?)?.ok_or(MISSING)
    }
}

fn read(entry: &Entry) -> Result<Option<Secret>, &'static str> {
    match entry.get_password() {
        Ok(value) => Ok(Some(Zeroizing::new(value))),
        Err(Error::NoEntry) => Ok(None),
        Err(_) => Err(VAULT_ERROR),
    }
}
fn update(entry: &Entry, key: Option<Secret>) -> Result<(), &'static str> {
    if let Some(key) = key {
        if key.trim().is_empty() || HeaderValue::from_str(&key).is_err() {
            return Err("invalid_key");
        }
        return entry.set_password(&key).map_err(|_| VAULT_ERROR);
    }
    match entry.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(_) => Err(VAULT_ERROR),
    }
}

// OS keychains can block while waiting for an unlock prompt.
pub async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, &'static str> + Send + 'static,
) -> Result<T, &'static str> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|_| VAULT_ERROR)?
}

#[tauri::command]
pub async fn ai_key_saved(service: Service) -> Result<bool, &'static str> {
    blocking(move || Ok(read(&service.entry()?)?.is_some())).await
}
#[tauri::command]
pub async fn update_ai_key(service: Service, key: Option<String>) -> Result<(), &'static str> {
    let key = key.map(Zeroizing::new);
    blocking(move || update(&service.entry()?, key)).await
}

#[cfg(test)]
mod tests {
    use super::*;
    fn service(protocol: &str, endpoint: &str) -> Service {
        Service {
            protocol: protocol.into(),
            endpoint: endpoint.into(),
            exact: false,
        }
    }
    #[test]
    fn credential_scope_uses_the_actual_destination() {
        let s = service("openai", "https://api.example.org/v1");
        assert_eq!(
            s.account(),
            service("openai", "https://api.example.org/v1/chat/completions").account()
        );
        for other in [
            service("anthropic", "https://api.example.org/v1"),
            service("openai", "https://api.example.org/v2"),
            service("openai", "https://elsewhere.example.org/v1"),
        ] {
            assert_ne!(s.account(), other.account());
        }
        for invalid in [
            "http://remote.test",
            "https://secret@remote.test",
            "https://example.org?key=no",
            "file:///tmp/test",
        ] {
            assert!(service("openai", invalid).account().is_err());
        }
        assert!(service("openai", "http://localhost:11434/v1")
            .account()
            .is_ok());
        assert!(service("tokenhub", "https://other.test/v1")
            .account()
            .is_err());
        assert_eq!(
            service("tokenhub", "https://tokenhub.tencentmaas.com/v1")
                .destination("demo")
                .unwrap()
                .as_str(),
            "https://tokenhub.tencentmaas.com/v1/chat/completions"
        );
        let gemini = service("gemini", "https://generativelanguage.googleapis.com/v1beta");
        assert_eq!(gemini.models_url().unwrap().path(), "/v1beta/models");
        assert_eq!(s.models_url().unwrap().path(), "/v1/models");
        assert_eq!(
            service("anthropic", "https://api.anthropic.com/v1/messages")
                .models_url()
                .unwrap()
                .path(),
            "/v1/models"
        );
        assert!(service("tokenhub", "https://other.test/v1")
            .models_url()
            .is_err());
        assert!(gemini.destination("../other?key=test").is_err());
        assert_eq!(
            gemini.destination("gemini-2.5-flash").unwrap().path(),
            "/v1beta/models/gemini-2.5-flash:generateContent"
        );
    }
    #[test]
    #[ignore = "uses the current user's real credential manager with an isolated temporary test entry"]
    fn system_keychain_roundtrip() {
        let name = format!(
            "test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        );
        let open = || Entry::new("com.cherry-markdown.app.ai.test", &name).unwrap();
        assert!(read(&open()).unwrap().is_none());
        update(&open(), Some(Zeroizing::new("dummy-first".into()))).unwrap();
        assert_eq!(read(&open()).unwrap().unwrap().as_str(), "dummy-first");
        update(&open(), Some(Zeroizing::new("dummy-replacement".into()))).unwrap();
        assert_eq!(
            read(&open()).unwrap().unwrap().as_str(),
            "dummy-replacement"
        );
        update(&open(), None).unwrap();
        assert!(read(&open()).unwrap().is_none());
        update(&open(), None).unwrap();
    }
}

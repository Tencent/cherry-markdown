use crate::ai_credentials::{blocking, Secret, Service};
use futures_util::future::{AbortHandle, Abortable};
use reqwest::{redirect::Policy, Client};
use serde_json::Value;
use std::{collections::HashMap, sync::Mutex, time::Duration};

// Pool connections across completions without retaining credentials on the client.
lazy_static::lazy_static! {
    static ref CLIENT: Result<Client, reqwest::Error> = Client::builder()
        .redirect(Policy::none())
        .timeout(Duration::from_secs(120))
        .build();
}

#[derive(Default)]
pub struct Requests(Mutex<HashMap<String, AbortHandle>>);

#[tauri::command]
pub fn cancel_ai(id: String, requests: tauri::State<'_, Requests>) {
    if let Some(handle) = requests.0.lock().unwrap().remove(&id) {
        handle.abort();
    }
}

#[tauri::command]
pub async fn generate_ai(
    id: String,
    service: Service,
    model: String,
    test_key: Option<String>,
    body: Value,
    webview: tauri::Webview,
    on_delta: Option<tauri::ipc::JavaScriptChannelId>,
    requests: tauri::State<'_, Requests>,
) -> Result<(u16, Value), &'static str> {
    let on_delta = on_delta.map(|id| id.channel_on(webview));
    let mut url = service.destination(&model)?;
    if on_delta.is_some() && service.protocol == "gemini" {
        url = url
            .join(&format!("./{model}:streamGenerateContent?alt=sse"))
            .map_err(|_| "invalid_model")?;
    }
    let protocol = service.protocol.clone();
    let test_key = test_key.map(Secret::new);
    let (handle, registration) = AbortHandle::new_pair();
    requests.0.lock().unwrap().insert(id.clone(), handle);
    let result = Abortable::new(
        async {
            let key = match test_key {
                Some(value) => value,
                None => blocking(move || service.load()).await?,
            };
            let request = CLIENT
                .as_ref()
                .map_err(|_| "network")?
                .post(url)
                .json(&body);
            let request = authenticate(request, &protocol, &key);
            let response = request.send().await.map_err(|_| "network")?;
            let status = response.status();
            let data = if status.is_success() {
                if let Some(channel) = on_delta.as_ref().filter(|_| {
                    response
                        .headers()
                        .get("content-type")
                        .and_then(|s| s.to_str().ok())
                        .is_some_and(|s| s.starts_with("text/event-stream"))
                }) {
                    return crate::ai_stream::read(response, &protocol, &key, channel)
                        .await
                        .map(|data| (status.as_u16(), data));
                }
                let data = response.json::<Value>().await.map_err(|_| "network")?;
                // Never forward an echoed authentication header from a misconfigured proxy.
                if echoes_key(&data, &key) {
                    return Err("network");
                }
                data
            } else {
                Value::Null
            };
            Ok((status.as_u16(), data))
        },
        registration,
    )
    .await;
    requests.0.lock().unwrap().remove(&id);
    result.map_err(|_| "cancelled")?
}

fn echoes_key(value: &Value, key: &str) -> bool {
    match value {
        Value::String(s) => s.contains(key),
        Value::Array(items) => items.iter().any(|item| echoes_key(item, key)),
        Value::Object(map) => map
            .iter()
            .any(|(k, v)| k.contains(key) || echoes_key(v, key)),
        _ => false,
    }
}

fn authenticate(
    request: reqwest::RequestBuilder,
    protocol: &str,
    key: &str,
) -> reqwest::RequestBuilder {
    match protocol {
        "anthropic" => request
            .header("anthropic-version", "2023-06-01")
            .header("x-api-key", key),
        "gemini" => request.header("x-goog-api-key", key),
        _ => request.bearer_auth(key),
    }
}

fn model_page(protocol: &str, data: &Value) -> Result<(Vec<String>, Option<String>), &'static str> {
    let gemini = protocol == "gemini";
    let items = data[if gemini { "models" } else { "data" }]
        .as_array()
        .ok_or("invalid_models")?;
    let names = items
        .iter()
        .filter_map(|item| {
            if gemini {
                let methods = item["supportedGenerationMethods"].as_array()?;
                if !methods.iter().any(|method| method == "generateContent") {
                    return None;
                }
                item["name"].as_str()?.strip_prefix("models/")
            } else {
                item["id"].as_str()
            }
        })
        .filter(|id| !id.is_empty() && id.len() <= 256 && !id.contains(['<', '>']))
        .map(str::to_owned)
        .collect();
    let next = match protocol {
        "gemini" => data["nextPageToken"].as_str(),
        "anthropic" if data["has_more"] == true => data["last_id"].as_str(),
        _ => None,
    };
    Ok((names, next.filter(|s| !s.is_empty()).map(str::to_owned)))
}

#[tauri::command]
pub async fn list_ai_models(
    service: Service,
    test_key: Option<String>,
    use_saved: bool,
) -> Result<Vec<String>, &'static str> {
    let url = service.models_url()?;
    let protocol = service.protocol.clone();
    let key = match test_key {
        Some(value) => Some(Secret::new(value)),
        None if use_saved => Some(blocking(move || service.load()).await?),
        None if protocol == "openai" => None,
        None => return Err("credential_missing"),
    };
    let client = CLIENT.as_ref().map_err(|_| "network")?;
    let mut names = Vec::new();
    let mut cursor: Option<String> = None;
    let start = std::time::Instant::now();
    for _ in 0..20 {
        let mut page = url.clone();
        if protocol == "gemini" || protocol == "anthropic" {
            let gemini = protocol == "gemini";
            page.query_pairs_mut()
                .append_pair(if gemini { "pageSize" } else { "limit" }, "100");
            if let Some(value) = &cursor {
                page.query_pairs_mut()
                    .append_pair(if gemini { "pageToken" } else { "after_id" }, value);
            }
        }
        let remaining = Duration::from_secs(20)
            .checked_sub(start.elapsed())
            .ok_or("network")?;
        let mut request = client.get(page).timeout(remaining);
        if let Some(key) = &key {
            request = authenticate(request, &protocol, key);
        }
        let response = request.send().await.map_err(|_| "network")?;
        if matches!(response.status().as_u16(), 404 | 405 | 501) {
            return Err("catalog_unsupported");
        }
        if !response.status().is_success() {
            return Err("list_failed");
        }
        let data = response.json::<Value>().await.map_err(|_| "network")?;
        if key.as_ref().is_some_and(|k| echoes_key(&data, k)) {
            return Err("network");
        }
        let (ids, next) = model_page(&protocol, &data)?;
        names.extend(ids);
        if next.is_none() || next == cursor {
            break;
        }
        cursor = next;
    }
    names.sort();
    names.dedup();
    Ok(names)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn parses_catalogs() {
        let data = json!({"models":[{"name":"models/chat","supportedGenerationMethods":["generateContent"]},{"name":"models/embed","supportedGenerationMethods":["embedContent"]}],"nextPageToken":"next"});
        assert_eq!(
            model_page("gemini", &data).unwrap(),
            (vec!["chat".into()], Some("next".into()))
        );
        let data = json!({"data":[{"id":"abc"}],"has_more":true,"last_id":"abc"});
        assert_eq!(
            model_page("anthropic", &data).unwrap(),
            (vec!["abc".into()], Some("abc".into()))
        );
        assert_eq!(
            model_page("tokenhub", &data).unwrap(),
            (vec!["abc".into()], None)
        );
    }
}

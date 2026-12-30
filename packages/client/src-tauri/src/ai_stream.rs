use serde_json::Value;
use tauri::ipc::Channel;

// Parse complete events only. A network chunk may split either a JSON token or a UTF-8 character.
#[derive(Default)]
struct Stream {
    line: Vec<u8>,
    event: String,
    text: String,
    sent: usize,
    // A successful finish reason is enough at EOF, but only [DONE] ends the stream early.
    complete: bool,
    saw_done: bool,
}

impl Stream {
    fn push(&mut self, bytes: &[u8], protocol: &str, key: &str) -> Result<&str, &'static str> {
        for &byte in bytes {
            if byte != b'\n' {
                self.line.push(byte);
                continue;
            }
            let line = std::str::from_utf8(&self.line)
                .map_err(|_| "incomplete")?
                .trim_end_matches('\r');
            if line.is_empty() && !self.event.is_empty() {
                let event = std::mem::take(&mut self.event);
                if event.trim() == "[DONE]" {
                    // Deliver text parsed earlier in this chunk, then stop reading.
                    self.complete = true;
                    self.saw_done = true;
                    break;
                }
                let data: Value = serde_json::from_str(&event).map_err(|_| "incomplete")?;
                self.append(protocol, &data)?;
            } else if let Some(data) = line.strip_prefix("data:") {
                self.event.push_str(data);
                self.event.push('\n');
            }
            self.line.clear();
        }
        // Withhold partial credential echoes even if the proxy splits them across events.
        let pending = &self.text[self.sent..];
        if pending.contains(key) {
            return Err("network");
        }
        let mut end = self.text.len();
        for (i, _) in pending.char_indices().rev().take(key.len()) {
            if key.starts_with(&pending[i..]) {
                end = self.sent + i;
            }
        }
        let start = self.sent;
        self.sent = end;
        Ok(&self.text[start..end])
    }

    fn append(&mut self, protocol: &str, data: &Value) -> Result<(), &'static str> {
        if !data["error"].is_null() {
            return Err("incomplete");
        }
        let reason = match protocol {
            "anthropic" => {
                if data["delta"]["type"] == "text_delta" {
                    self.text
                        .push_str(data["delta"]["text"].as_str().unwrap_or_default());
                }
                data["delta"]["stop_reason"].as_str()
            }
            "gemini" => {
                let item = &data["candidates"][0];
                if let Some(parts) = item["content"]["parts"].as_array() {
                    for part in parts {
                        if part["thought"] != true {
                            self.text
                                .push_str(part["text"].as_str().unwrap_or_default());
                        }
                    }
                }
                item["finishReason"].as_str()
            }
            _ => {
                let choice = &data["choices"][0];
                self.text
                    .push_str(choice["delta"]["content"].as_str().unwrap_or_default());
                choice["finish_reason"].as_str()
            }
        };
        if let Some(reason) = reason {
            if !matches!(reason, "stop" | "STOP" | "end_turn" | "stop_sequence") {
                return Err("incomplete");
            }
            self.complete = true;
        }
        Ok(())
    }
}

pub async fn read(
    mut response: reqwest::Response,
    protocol: &str,
    key: &str,
    channel: &Channel<String>,
) -> Result<Value, &'static str> {
    let mut stream = Stream::default();
    while let Some(bytes) = response.chunk().await.map_err(|_| "network")? {
        let delta = stream.push(&bytes, protocol, key)?;
        if !delta.is_empty() {
            channel.send(delta.to_owned()).map_err(|_| "cancelled")?;
        }
        if stream.saw_done {
            break;
        }
    }
    if !stream.saw_done {
        stream.push(b"\n\n", protocol, key)?;
    }
    if !stream.complete || stream.text.trim().is_empty() {
        return Err("incomplete");
    }
    Ok(Value::String(stream.text))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn split_events_and_private_thoughts() {
        let mut stream = Stream::default();
        let events="data: {\"candidates\":[{\"content\":{\"parts\":[{\"thought\":true,\"text\":\"hidden\"},{\"text\":\"深圳\"}]},\"finishReason\":\"STOP\"}]}\r\n\r\n";
        for b in events.bytes() {
            stream.push(&[b], "gemini", "test-key").unwrap();
        }
        assert_eq!(stream.text, "深圳");
        assert!(stream.complete);
    }
    #[test]
    fn done_ends_the_stream_even_with_trailing_bytes_in_the_same_chunk() {
        let mut stream = Stream::default();
        let start = "data: {\"choices\":[{\"delta\":{\"content\":\"完成\"}}]}\r\n\r\ndata: [DO";
        assert_eq!(
            stream.push(start.as_bytes(), "openai", "test-key"),
            Ok("完成")
        );
        let end = b"NE]\r\n\r\ndata: {\"error\":\"after completion\"}\n\n";
        assert_eq!(stream.push(end, "openai", "test-key"), Ok(""));
        assert_eq!(stream.text, "完成");
        assert!(stream.saw_done);
    }

    #[test]
    fn blocks_split_echo_and_truncation() {
        let mut stream = Stream::default();
        let event = |text: &str| {
            format!(
                "data: {}\n\n",
                serde_json::json!({"choices":[{"delta":{"content":text}}]})
            )
        };
        assert_eq!(
            stream.push(event("ok-se").as_bytes(), "openai", "secret"),
            Ok("ok-")
        );
        assert!(stream
            .push(event("cret").as_bytes(), "openai", "secret")
            .is_err());
        assert!(Stream::default()
            .append(
                "anthropic",
                &serde_json::json!({"delta":{"stop_reason":"max_tokens"}})
            )
            .is_err());
    }
}

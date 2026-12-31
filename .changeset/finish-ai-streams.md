---
'@cherry-markdown/client': patch
---

fix(client): AI 写作收到流式响应的 `[DONE]` 后立即结束读取，避免服务保持连接或后续消息导致已完成的内容一直等待或被判为失败。

---
'cherry-markdown': minor
---

feat(stream): CherryStream 的 `setMarkdown` 和 `setValue` 支持传入 `{ final: true }`，结束或中断输入时可用相同文本刷新，隐藏光标并停止仅由流式模式启用的自动补全。各语法的 `selfClosing` 配置仍然生效。

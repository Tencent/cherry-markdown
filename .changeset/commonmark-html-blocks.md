---
'cherry-markdown': major
'@cherry-markdown/miniprogram': major
---

BREAKING CHANGE 默认按 CommonMark §4.6 识别原始 HTML 块。需要在 div 中解析 Markdown 时，请在内容前后留空行，或设置 `engine.syntax.htmlBlock.commonMark` 为 `false` 恢复旧版混排规则。

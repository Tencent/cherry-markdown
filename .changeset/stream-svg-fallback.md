---
'cherry-markdown': patch
---

fix(svg): 流式输出进入后续正文或显式调用 `clearFlowSessionCursor()` 时，将未闭合的 SVG 回退为源码；自动隐藏光标时仍保留渐进绘制。

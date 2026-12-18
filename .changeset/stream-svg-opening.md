---
'cherry-markdown': patch
---

fix(svg): 流式预览仅临时补齐末尾的 SVG，显式开启 `svg.selfClosing` 时也补齐后接正文的图形。未写完的起始标签按文本展示。

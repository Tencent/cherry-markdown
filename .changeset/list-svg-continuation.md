---
'cherry-markdown': patch
---

fix(list): 按列表项的内容起始列判断缩进 SVG 的归属，修复列表拆分、嵌套层级错位及行内 SVG 导致的同步滚动行数偏差。跨行的方括号保留为正文，避免误识别为任务复选框。

修复关闭列表混合嵌套（`listNested: false`）且设置 `indentSpace: 4` 时，首个列表项找不到父节点导致的渲染异常。

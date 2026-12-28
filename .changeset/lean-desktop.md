---
'@cherry-markdown/client': patch
---

fix(client): 修复长截图导出可能卡住的问题，按需加载截图和 Word 导出模块，减少打开和另存文件时的重复写入，并移除无法打开的 Draw.io 菜单项。

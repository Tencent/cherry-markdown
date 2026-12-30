---
'cherry-markdown': patch
---

fix(htmlparser): 修复粘贴加粗、斜体内容时格式错误的问题

  - 文字首尾带空格时，加粗和斜体可以正常渲染，不再显示 `**`。
  - 粘贴 Google Docs 内容时，不再把全部内容加粗。

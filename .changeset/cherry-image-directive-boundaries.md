---
'cherry-markdown': patch
---

fix(image): 修复图片描述中的普通标签被误识别为布局属性的问题

  - 避免 `#Blue`、`#Shadow` 等标签触发图片装饰。
  - 避免 `#centered`、`#100pxwide` 等内容改变图片对齐方式或尺寸。

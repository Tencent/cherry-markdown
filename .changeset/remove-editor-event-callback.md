---
'cherry-markdown': patch
---

fix(events): 修复调用 `off` 后无法移除通过 `on` 注册的 `afterInit` 和 `afterChange` 回调的问题。

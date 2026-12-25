---
'cherry-markdown': patch
---

fix(mermaid): 升级 mermaid 到 12.4.1，并移除发布产物中的 `/* @__PURE__ */` 注解，避免下游打包器将布局算法注册误判为无副作用而摇树，导致流程图、状态图、类图等退化为源码显示。

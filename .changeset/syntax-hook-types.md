---
'cherry-markdown': minor
---

fix!: 修复 `createSyntaxHook` 返回的类无法通过 TypeScript 注册到 `engine.customSyntax` 的问题。行内和段落 Hook 分别推导实例与回调类型，`rule` 在配置和段落缓存初始化后执行。

自定义语法请使用 `sentence` 或 `paragraph`，渲染回调需返回字符串。仅段落语法支持 `needCache`，请移除未生效的 `defaultCache` 选项。

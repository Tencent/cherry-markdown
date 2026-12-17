---
'cherry-markdown': minor
---

fix!: 修复 `createSyntaxHook` 返回的类无法通过 TypeScript 注册到 `engine.customSyntax` 的问题。行内和段落 Hook 分别推导实例与回调类型，运行时行为保持不变。

类型检查收紧。请使用 `sentence` 或 `paragraph`，渲染回调需返回字符串，缓存选项仅适用于段落 Hook。

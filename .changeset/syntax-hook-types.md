---
'cherry-markdown': patch
---

fix(types): 修复 `createSyntaxHook` 返回类型缺少继承成员，导致自定义语法无法直接注册到 `engine.customSyntax` 的问题。

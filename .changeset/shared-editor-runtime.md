---
'cherry-markdown': patch
---

新增 DOM 独立的公开共享入口 `cherry-markdown/shared.js` 和 `cherry-markdown/prism.js`。行内语法、图片规则、URL 策略、复制及图表文案由 Cherry 与外部编辑器共用单一实现；代码高亮和 token 化共用 Cherry 的语言配置和 Prism 钩子，不加载编辑器或工具栏。

本次 Milkdown 重构直接依赖这些新入口，必须与包含这些新入口的 Cherry 版本一同发布。版本 PR 应同步更新 Milkdown 的 Cherry 内部依赖版本，不支持缺少这些入口的旧 Cherry 版本，也不添加旧实现回退。

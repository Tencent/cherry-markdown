---
'cherry-markdown': patch
---

新增可在无 DOM 环境使用的 `cherry-markdown/shared.js`，提供行内语法、图片规则、URL 策略、复制及图表文案。浏览器版 Engine Core ESM 新增 `tokenizeCode` 具名导出，复用代码高亮已有的 Prism 语言配置和钩子。默认导出、Node 和 UMD 入口保持不变。

本次 Milkdown 重构直接依赖这些新入口，必须与包含这些新入口的 Cherry 版本一同发布。版本 PR 应同步更新 Milkdown 的 Cherry 内部依赖版本，不支持缺少这些入口的旧 Cherry 版本，也不添加旧实现回退。

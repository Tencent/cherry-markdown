---
'@cherry-markdown/milkdown': minor
---

`cherryMilkdown()` 现在统一使用 Shadow DOM 并自动加载样式。移除 `@cherry-markdown/milkdown/style.css` 入口，接入方可以通过 CSS 变量和 `::part()` 定制编辑区。

新增 `createEChartsRenderers({ transformOption })`，代码块和表格图表都可以覆盖预览数据，原配置和 Markdown 按原样保存。

收紧公开配置和 Engine 渲染钩子的类型与运行时校验。未知字段、非法值和冲突配置返回明确错误，随包提供配置范围说明。

统一公开 API：根入口仅提供具名 `cherryMilkdown`，图表入口仅提供 `createEChartsRenderers`；移除默认导出、预创建图表渲染器及重复类型别名。实例仅保留 `getMarkdown`、`setMarkdown`、`setTheme`、`focus`、`destroy`，不再暴露 Engine 或接受任意 Milkdown 插件。上传统一为 `fileUpload(file, { signal }) => Promise<string>`；渲染回调不再接收内部 Engine。不保留这些旧接口的兼容层。

将 Cherry 和 Milkdown Kit 改为精确的内部运行时依赖，接入方不再单独管理底层 SDK 和渲染引擎版本；本包统一验证升级，预览包自动使用同批 Cherry 运行时。

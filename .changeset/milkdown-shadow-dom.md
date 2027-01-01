---
'@cherry-markdown/milkdown': patch
---

refactor(milkdown)!: 统一实验版编辑器的入口、样式隔离和代码高亮

  - **编辑器入口**：改用具名导出 `cherryMilkdown`。移除默认导出、预创建的图表渲染器和重复类型别名。实例提供 `getMarkdown`、`setMarkdown`、`setTheme`、`focus` 和 `destroy`。
  - **样式**：编辑区统一使用 Shadow DOM 并自动加载样式。请移除 `@cherry-markdown/milkdown/style.css` 引用，改用 CSS 变量和 `::part()` 定制。
  - **代码块**：语言菜单与 Cherry 共用语法清单，支持 `golang`、`c++` 和 `c#` 等别名。语法高亮保留 Markdown 中的别名写法。
  - **图表**：从 `@cherry-markdown/milkdown/echarts` 导入 `createEChartsRenderers({ transformOption })`，可覆盖代码块和表格图表的预览数据，保留原配置和 Markdown。
  - **配置**：未知字段、非法值和冲突配置会报错。实例和渲染回调不再暴露内部 Engine，不再接受任意 Milkdown 插件。上传回调改为 `fileUpload(file, { signal }) => Promise<string>`。
  - **依赖**：Milkdown 管理 Cherry 和 Milkdown Kit 的精确版本。预览包自动使用同批 Cherry 依赖。

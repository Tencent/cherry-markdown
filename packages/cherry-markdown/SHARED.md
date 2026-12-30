# Cherry 与 Milkdown 的共享边界

Cherry 维护语法和高亮规则。Milkdown 负责可编辑节点、选区以及撤销。两个包共用源码中的规则，各自的发布入口保持独立。

- `src/utils/regexp.js` 维护行内语法和图片整体语法。Cherry Hook 独立编译正则，Milkdown 的 `wysiwyg/inline-syntax.ts` 从 `#engine` 读取同一份 `inlineRules`，将捕获组映射到 ProseMirror 标记。`src/utils/inlineCode.js` 识别行内代码及转义反引号。
- `src/utils/image.js` 负责解析图片描述、读取布局状态和生成相对描述起点的修改区间。Cherry 使用 `imageSource.js` 关联预览和源码，由 CodeMirror 映射区间。Milkdown 的 `native-layout.ts` 将修改应用于 ProseMirror 节点的描述，保留紧凑指令格式。Mermaid 围栏仅复用尺寸和对齐规则。
- `src/utils/prism.js` 负责语法注册和别名解析。`src/utils/code-preview-language-setting.js` 区分输入提示与高亮菜单。新增语言时只调整 Cherry 的配置。
- `src/index.milkdown.js` 是工作区内部的构建入口。它把 Engine Core、分词、菜单和编辑辅助函数放在同一张模块依赖图中。分词执行 Prism 的前后钩子，Milkdown 将结果映射为 ProseMirror 装饰。
- Milkdown 构建时调用 `build/vite.milkdown.mjs` 生成包内的 `#engine`，不向 Cherry 根入口、Engine Core 或 Milkdown 根入口添加导出。消费者无需访问仓库源码。

一个 Milkdown 运行时内的所有实例共用一份 Prism。私有构建让语言模块直接导入核心，避免读写宿主的 `window.Prism`。页面同时加载独立的 Cherry 完整单文件时，两份产物各自包含 Prism。需要跨产物去重时必须调整分发方式，不能依赖页面上的全局变量。

升级 Prism 后，检查菜单别名、分词与 HTML 高亮是否对应，并验证编辑、撤销和多个实例的独立性。调整私有入口时同步检查 Milkdown 的 `src/cherry/dist.d.ts` 和实际安装包。

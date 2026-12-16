# Cherry 构建与 Prism 配置

此目录维护 Cherry 的包内构建脚本、Prism 语言清单与兼容转换，不承载编辑器、图表、语法解析等业务逻辑。

通用库构建配置位于仓库根目录 [`build/library.mjs`](../../../build/library.mjs)，由主包、附加插件和小程序分别引用。各包保留自己的入口、外部依赖、别名、全局名称、版本注入和兼容配置，复用范围见[仓库公共构建说明](../../../build/README.md)。

| 模块                   | 使用方                              | Cherry 专属职责                                                                     |
| ---------------------- | ----------------------------------- | ----------------------------------------------------------------------------------- |
| `prism-languages.json` | `prism.js`                          | 维护 Prism 语法组件和扩展清单                                                       |
| `prism.js`             | Cherry Vite 插件、Milkdown 生成脚本 | 按 Cherry 语言清单加载 Babel 依赖与别名，并执行限定于 Prism core 的全局变量兼容转换 |
| `prism.plugin.js`      | Cherry 开发、测试和发布构建、小程序 | 将 Cherry Prism 转换接入 Vite 与依赖预构建流程                                      |

Prism 转换的归属保持在 Cherry 主包，因为语言支持与兼容策略由 Cherry 定义。Milkdown 直接调用转换函数，保留 TypeScript 发布和独立高亮运行时生成流程，不调用 Vite 插件钩子，也不将这些构建脚本带入发布产物。

高亮模块的内部约定只有两项。`codeLanguages` 提供可选语言和别名，`highlightCode(source, requested)` 同步返回 `{ language, html }`，其中 `html` 只包含已转义的行内高亮片段并保留换行。`CodeBlock` 负责行号、外层标签和交互，沿用现有自定义 `highlighter` 回调约定。

新增语言时，在 `prism-languages.json` 中填写 Prism 组件名。Prism 自动注册依赖和原生别名，Cherry 特有的别名集中在 `src/utils/prism.js`。预览菜单和输入提示从已加载的语法生成，`code-preview-language-setting.js` 维护常用语言的显示顺序。代码高亮菜单使用 `tex` 和 `plant-uml`，保留 `latex` 和 `plantuml` 供输入提示触发专用渲染。

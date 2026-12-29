# Cherry 构建与 Prism 配置

此目录维护 Cherry 的包内构建脚本、Prism 语言清单与兼容转换，不承载编辑器、图表、语法解析等业务逻辑。

通用库构建配置位于仓库根目录 [`build/library.mjs`](../../../build/library.mjs)，由主包、附加插件和小程序分别引用。各包保留自己的入口、外部依赖、别名、全局名称、版本注入和兼容配置，复用范围见[仓库公共构建说明](../../../build/README.md)。

| 模块                   | 使用方                              | Cherry 专属职责                                                                     |
| ---------------------- | ----------------------------------- | ----------------------------------------------------------------------------------- |
| `prism-languages.json` | `prism.js`                          | 维护 Prism 语法组件和扩展清单                                                       |
| `prism.js`             | Cherry Vite 插件、Milkdown 生成脚本 | 按 Cherry 语言清单通过 Prism 原生加载器解析语言依赖与别名，并执行限定于 Prism core 的全局变量兼容转换 |
| `prism.plugin.js`      | Cherry 开发、测试和发布构建、小程序 | 将 Cherry Prism 转换接入 Vite 与依赖预构建流程                                      |

Prism 转换的归属保持在 Cherry 主包，因为语言支持与兼容策略由 Cherry 定义。Milkdown 直接调用转换函数，保留 TypeScript 发布和独立高亮运行时生成流程，不调用 Vite 插件钩子，也不将这些构建脚本带入发布产物。

高亮模块的内部约定只有两项。`codeLanguages` 提供可选语言和别名，`highlightCode(source, requested)` 同步返回 `{ language, html }`，其中 `html` 只包含已转义的行内高亮片段并保留换行。`CodeBlock` 负责行号、外层标签和交互，沿用现有自定义 `highlighter` 回调约定。

新增语言时，在 `prism-languages.json` 中填写 Prism 组件名。Prism 自动注册依赖和原生别名，Cherry 特有的别名集中在 `src/utils/prism.js`。预览菜单和输入提示根据已加载的语法生成，按语言名称排序。代码高亮菜单使用 `tex` 和 `plant-uml`，保留 `latex` 和 `plantuml` 供输入提示触发专用渲染。

## 构建入口和压缩策略

在仓库根目录运行以下命令。

| 命令                                       | 产物                                                                                         |
| ------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `vp run build:core`                        | 清理并生成主包完整的 JS、声明、样式、字体和 source map                                       |
| `vp run -F cherry-markdown build:js`       | 同一进程依次构建 14 个插件和 11 个主包 JS，不清理已有文件                                    |
| `vp run build:fast`                        | 用 Vite 8 的 Oxc 压缩 6 个主包 ESM，写到包内 `node_modules/.cache/cherry-esm/`，仅供本地验证 |
| `vp run -F cherry-markdown test:artifacts` | 在完整构建后验证发布产物，包括 UMD 全局变量、ES5、Prism、类型和 source map                   |

只构建部分文件时，可以同时指定主包和插件。插件 ID 是相对于 `src/addons` 的路径，省略扩展名。所有参数都在输出前校验。

```sh
vp run -F cherry-markdown build:js --targets=engine-core-esm,advance/cherry-table-echarts-plugin --formats=es
vp run -F cherry-markdown build:fast --targets=stream-esm
```

- 在 `entries.js` 声明入口、依赖边界、文件名和 UMD 全局变量。Node 入口单独替换 Engine 和 Sanitizer。
- 在 `library-config.js` 维护插件和压缩策略。Full UMD 跳过 Oxc 压缩，保留 source map。其他入口使用 Oxc。主包显式开启紧凑代码生成，保留 ESM 的副作用注解。快速构建与发布构建共用同一套 ESM 配置。
- `run-build.js` 统一调度。独立文件仍逐个调用 Vite，避免多入口产生额外共享 chunk。UMD 在生成最终文件时统一由 SWC 降级到 ES5 并紧凑输出，辅助函数隔离在闭包中。Full UMD 的 source map 需要合并原始映射并补偿闭包增加的一行。
- 包内原先的 `build:full`、`build:core`、`build:engine`、`build:stream` 均可用 `node build/run-build.js main` 替代。插件单独构建使用 `node build/run-build.js addons`。根目录的 `pnpm build:core` 保持不变。
- `vite.config.ts` 的 Vite+ 任务并行处理 JS、声明和样式。样式依赖字体，声明路径在最后修正。字体缓存区分 `SOURCE_DATE_EPOCH`。只重新生成字体时，在包内运行 `vp run iconfont`。

## 跨包复用

- `shared/source.js` 为主包和小程序的构建、测试提供相同的别名和 Prism 插件。小程序单独指定 Sanitizer。
- `shared/helpers.js` 是浏览器工具函数的内部入口。`shared/runtime.js` 构建独立的工具函数和 Prism 模块，`shared/metadata.js` 提供语法规则、图片匹配模式和图表文案。这些构建接口不进入主包的公开导出。
- 完整构建把 25 个 JS 文件拆成两个互斥任务。`engine-runtime` 生成 Milkdown 所需的 3 个 ESM 文件，`bundle` 生成其余 22 个文件。单测和完整构建复用同一份任务缓存。手动按目标构建仍使用 `build:js`。

## 比对发布产物

两次构建使用相同的 Node 版本、锁文件、安装方式和 `SOURCE_DATE_EPOCH`（Unix 秒）。未设置该变量时，字体工具会使用当前时间。换用其他依赖布局时，即使 JS 相同，source map 的源文件路径也可能发生变化。

```sh
export SOURCE_DATE_EPOCH=$(git log -1 --format=%ct)
vp run build:core
baseline=$(mktemp -d)
cp -R packages/cherry-markdown/dist "$baseline/dist"
# 修改构建逻辑后，在同一 shell 内重新运行
vp run build:core
git diff --no-index --exit-code --stat "$baseline/dist" packages/cherry-markdown/dist
vp run -F cherry-markdown test:artifacts
```

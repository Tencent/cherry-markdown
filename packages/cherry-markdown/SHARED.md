# Cherry Markdown 共享入口

语法和图片工具可通过 `cherry-markdown/shared.js` 在无 DOM 环境使用。代码分词由浏览器版 Engine Core ESM 提供，与代码块高亮共用 Prism。两个入口均随 npm 包提供 TypeScript 声明。

```ts
import { imageLayoutState, inlineRules } from 'cherry-markdown/shared.js';
import { tokenizeCode, type CodeToken } from 'cherry-markdown/dist/cherry-markdown.engine.core.esm.js';

const layout = imageLayoutState('示例图#100px#border#right');
// layout 为 { alignment: 'right', border: true, shadow: false, radius: false }

const { begin, content, end } = inlineRules.HighLight;
const highlight = new RegExp(begin + content + end, 'g');
const tokens: CodeToken[] = tokenizeCode('const count = 1;', 'javascript');
```

## 语法和编辑辅助函数

`cherry-markdown/shared.js` 提供以下导出。

| 导出                       | 用途与约束                                                                                                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inlineRules`              | 行内语法的只读定义。每条规则包含 `begin`、`content`、`end` 三段正则表达式源码。用 `groups` 读取分隔符、正文和属性的捕获组位置，颜色规则另提供 `nestedContent` 匹配嵌套颜色。  |
| `imagePatterns`            | 图片尺寸、装饰和对齐的正则表达式源码，分别对应 `size`、`decoration`、`alignment`。指令可以连续书写，例如 `#100px#B#right`。`#Blue`、`#RIGHT` 等普通文本不会被拆成单字母指令。 |
| `imageLayoutState(alt)`    | 从图片描述中读取对齐方式以及边框、阴影和圆角状态。                                                                                                                            |
| `isValidScheme(url)`       | 按 Cherry 的协议规则检查 URL。调用方仍需根据链接、图片等使用场景校验输入。                                                                                                    |
| `copyToClip(text?, html?)` | 在浏览器中复制纯文本或 HTML。返回 `Promise<void>`，调用方应处理复制失败。                                                                                                     |
| `chartLocale`              | 表格图表插件使用的默认中文文案，包括地图加载、失败和重试提示。                                                                                                                |

使用全局正则时，请为每个使用方创建独立的 `RegExp`，避免多个编辑器共享 `lastIndex`。

## 浏览器代码分词

浏览器版 Engine Core ESM 保留默认导出和原有具名导出，另提供 `tokenizeCode(source, language?)` 和类型 `CodeToken`。语言留空或找不到对应语法时，默认按 JavaScript 处理。导入分词函数需要浏览器环境，无需创建编辑器实例。Node 和 UMD 入口保持原有接口。

分词与 Cherry 代码高亮共用语言配置，并执行 Prism 的 `before-tokenize` 和 `after-tokenize` 钩子。返回值为数组，每一项可以是文本，也可以是带有 `type`、可选 `alias` 和嵌套 `content` 的对象。需要在编辑器中标记代码范围时，按顺序遍历嵌套内容并累加文本长度。

## 维护与升级

- 修改语法、图片属性或高亮行为时，在 Cherry 内更新共享实现。使用方通过公开入口引用，避免复制规则或直接调用内部 Hook。
- 升级 Prism 时，在 Cherry 内检查语言清单、别名、嵌套语言和分词钩子。即使类型不变，也要核对分词后的文本与原文一致，避免编辑器高亮位置偏移。
- 修改行内规则时，检查捕获组的顺序和含义。修改图片规则时，验证读取、修改和保存后的 Markdown。使用方可能依赖这些行为。
- 发布时确认 `shared-esm` 和 `engine-core-esm` 两个构建目标及其入口声明都已打包。共享接口变更应附带 Cherry 的变更说明，并在版本 PR 中同步使用方的依赖版本。

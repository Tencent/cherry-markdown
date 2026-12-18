---
'cherry-markdown': patch
---

## 代码块语言切换与语法高亮

修复混排图表、公式和同语言代码块时，切换语言可能修改其他代码块的问题。切换语言时保留尺寸、对齐标记和围栏缩进。

代码高亮菜单和输入提示改为按名称排序。高亮菜单使用 `tex` 表示 LaTeX 源码，`latex` 仍可用于公式渲染。补齐 Kotlin、Elixir、Haskell 高亮，支持 `golang`、`c++`、`c#` 别名。相关代码块的 CSS 类名从 `language-javascript` 变为实际语言对应的类名，例如 `language-cpp`。自定义样式如依赖旧类名，请同步调整。

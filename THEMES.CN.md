# 自定义主题

从 Cherry Markdown 0.10.0 开始，编辑器主主题通过 CSS 变量控制。npm 包不再包含
`src` 目录，因此不建议直接修改 `node_modules` 中的主题文件；请将覆盖样式放在项目
自己的 CSS 文件中。

## 1. 编写主题样式

请在 Cherry 内置样式之后加载自定义样式：

```html
<link rel="stylesheet" href="./node_modules/cherry-markdown/dist/cherry-markdown.css" />
<link rel="stylesheet" href="./custom.css" />
```

在 `.cherry.theme__<className>` 下定义主题：

```css
/* custom.css */
.cherry.theme__custom {
  --primary-color: #7cbf7f;
  --secondary-color: #c8f1d7;
}
```

## 2. 注册并启用主题

将相同的类名加入 `themeSettings.themeList`，并通过 `mainTheme` 启用：

```html
<div id="markdown-container" style="width: 500px; height: 600px"></div>
<script src="./node_modules/cherry-markdown/dist/cherry-markdown.min.js"></script>
<script>
  new Cherry({
    id: 'markdown-container',
    value: '## Hello world',
    themeSettings: {
      themeList: [
        { className: 'default', label: '默认' },
        { className: 'custom', label: '自定义' },
      ],
      mainTheme: 'custom',
      codeBlockTheme: 'default',
    },
  });
</script>
```

使用打包工具时，通过项目现有的资源构建流程引入 Cherry 样式和自定义覆盖样式即可，
`themeSettings` 配置不变。

## 可用变量

编辑器使用的 CSS 变量见
[`semantic.scss`](./packages/cherry-markdown/src/sass/variables/semantic.scss)。也可以从
[`src/sass/themes`](./packages/cherry-markdown/src/sass/themes) 中选取已有主题，将需要的
规则复制到项目自己的样式表后再修改。

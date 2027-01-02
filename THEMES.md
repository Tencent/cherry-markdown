# Custom themes

Since Cherry Markdown 0.10.0, the main editor theme is controlled with CSS variables.
The npm package does not include the `src` directory, so theme files should not be
edited inside `node_modules`; keep your overrides in your own CSS file instead.

## 1. Add your theme CSS

Load your stylesheet after Cherry's built-in stylesheet:

```html
<link rel="stylesheet" href="./node_modules/cherry-markdown/dist/cherry-markdown.css" />
<link rel="stylesheet" href="./custom.css" />
```

Define the theme under `.cherry.theme__<className>`:

```css
/* custom.css */
.cherry.theme__custom {
  --primary-color: #7cbf7f;
  --secondary-color: #c8f1d7;
}
```

## 2. Register the theme

Add the same class name to `themeSettings.themeList` and select it with
`mainTheme`:

```html
<div id="markdown-container" style="width: 500px; height: 600px"></div>
<script src="./node_modules/cherry-markdown/dist/cherry-markdown.min.js"></script>
<script>
  new Cherry({
    id: 'markdown-container',
    value: '## Hello world',
    themeSettings: {
      themeList: [
        { className: 'default', label: 'Default' },
        { className: 'custom', label: 'Custom' },
      ],
      mainTheme: 'custom',
      codeBlockTheme: 'default',
    },
  });
</script>
```

When using a bundler, import the Cherry CSS and your override CSS through the
application's normal asset pipeline. The same `themeSettings` configuration applies.

## Available variables

See [`semantic.scss`](./packages/cherry-markdown/src/sass/variables/semantic.scss)
for the CSS variables used by the editor. You can also copy rules from an existing
theme in [`src/sass/themes`](./packages/cherry-markdown/src/sass/themes) into your
own stylesheet and adjust them there.

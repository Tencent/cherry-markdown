# Cherry theme tokens

Set these properties on the editor's theme root. Each editor can have its own palette.
The full editor and preview-only stylesheets share the eight built-in themes.
Component properties such as `--toolbar-btn-hover-bg` remain independently configurable.

| Public token | Deprecated in 0.12.0 | Purpose |
| --- | --- | --- |
| `--cherry-brand-color` | `--primary-color` | Brand accent, including the chart accent |
| `--cherry-brand-color-light` | `--secondary-color` | Tinted brand surface |
| `--cherry-text-color-primary` | `--base-font-color` | Primary text |
| `--cherry-text-color-secondary` | `--base-sub-font-color` | Secondary text |
| `--cherry-editor-bg` | `--base-editor-bg` | Editor canvas |
| `--cherry-previewer-bg` | `--base-previewer-bg` | Preview surface |
| `--cherry-border-color` | `--base-border-color` | Default border |
| `--cherry-text-color-link` | `--md-link-color` | Markdown link text |
| `--cherry-text-color-link-hover` | `--md-link-hover-color`, unthemed fallback `--color-link-hover` | Hovered Markdown links |
| `--cherry-bg-color-selected` | | Selected control background |
| `--cherry-editor-line-highlight-bg` | | Preview highlight for the current editor line |

Applications using TDesign can map their palette on individual instances. Load overrides after Cherry's stylesheet.

```css
.cherry.docs-editor {
  --cherry-brand-color: var(--td-brand-color);
  --cherry-brand-color-light: var(--td-brand-color-light);
  --cherry-text-color-link: var(--td-text-color-link);
  --cherry-text-color-link-hover: var(--td-brand-color-hover);
}
```

## Migrating through 0.12.x

Throughout 0.12.x existing names remain readable, and an explicit old-name override takes precedence at the point of use. Set the new names on the theme root. For example, migrate a theme's `--secondary-color` to `--cherry-brand-color-light` to retain its shared uses, or set the selection and line highlight tokens independently.

A legacy override inside a preview subtree still works in 0.12.x. When migrating just that subtree, scope the new token to it and apply the property at the consuming selector, for example `.notice a:hover { color: var(--cherry-text-color-link-hover); }`. An inherited legacy alias can otherwise mask a new value set only on the descendant.

## Removing compatibility in 0.13.0

Delete `src/theme-compat/`, its Sass import and mixin calls in `sass/cherry.scss` and `sass/markdown_pure.scss`, and the compatibility re-export in `theme/index.js`. Components keep using the same Sass and JavaScript readers. The standard readers use only the public names.

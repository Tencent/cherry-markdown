# @cherry-markdown/milkdown

An out-of-the-box Milkdown/ProseMirror WYSIWYG Markdown editor that reuses Cherry Markdown parsing, rendered HTML, and visual styles. It does not create a Cherry editor or Previewer and is independent from Cherry's editor modes.

Requires Node.js 22+. Cherry and Milkdown Kit are exact internal dependencies managed by this package; consumers do not install or configure them separately. Optional capability peer ranges are declared in [package.json](./package.json). See [release setup](./RELEASING.md) for versioning and npm publisher configuration.

## Minimal React setup

The main entry and `/echarts` both access the browser DOM at import time. For server-side rendering (SSR), dynamically import each entry you use after the component mounts in the browser. Top-level type-only imports are safe.

```tsx
'use client';

import { useEffect, useRef } from 'react';
import type { CherryMilkdownInstance } from '@cherry-markdown/milkdown';

export function Editor() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false;
    let instance: CherryMilkdownInstance | undefined;
    async function mount() {
      const { cherryMilkdown } = await import('@cherry-markdown/milkdown');
      if (disposed || !root.current) return;
      const editor = await cherryMilkdown({
        root: root.current,
        value: '# Hello',
        onChange: ({ markdown }) => console.log(markdown),
      });
      if (disposed) return editor.destroy();
      instance = editor;
    }
    void mount().catch(console.error);
    return () => {
      disposed = true;
      void instance?.destroy();
    };
  }, []);
  return <div ref={root} />;
}
```

The package creates a default `CherryEngine`. Pass `engine` only when reusing custom Cherry Engine hooks or rendering configuration.

## API

See [configuration scope](./CONFIGURATION.md) for defaults, dependencies and supported options. Unknown keys, invalid values and conflicting Engine options reject creation with a field-specific TypeError.

- `cherryMilkdown(options)` creates an independent editor.
- `getMarkdown()` reads Markdown.
- `setMarkdown(markdown, { emit? })` remains a full replacement outside IME and emits by default. During composition, the latest external write is rebased after commit when non-conflicting, preserving input, caret and undo history. Same-value echoes neither replay preedit text nor cancel other queued updates. Overlapping or unsafe updates preserve local input and report `onError(error, 'parse')`; this is not a collaborative-editing protocol. `emit: false` silences the external edit, not concurrently committed local input, whose `onChange` contains the merged result.
- `setTheme(theme)` switches the Cherry theme without changing Markdown or history. ECharts reuses Cherry's lightweight theme update without replacing chart data; Mermaid redraws inside its node without replacing the source editor.
- `focus()` focuses the editor.
- `destroy()` releases the editor, overlays, NodeViews, and renderer resources.
- `bubble` enables the selection Bubble (default `true`), with bold, italic, underline, strikethrough, inline code, highlight, and links.
- `readonly` creates a read-only surface.
- `theme` selects a Cherry theme and defaults to `default`; `dark`, `abyss`, `green`, `red`, `gray`, `violet`, and `blue` are supported.
- `renderers` registers optional renderers by fenced-code language. Matching fences automatically gain source expansion and live updates; `tableChart` is reserved for table-chart previews.
- When formulas are enabled, import `mathlive/fonts.css` in the application. The base stylesheet does not require the optional MathLive peer.
- `fileUpload` optionally uploads a selected image. Resolve a URL from the returned Promise; Markdown changes only after the user confirms Save.

Panel titles normalize whitespace according to their directive grammar. Detail item titles trim outside whitespace and retain the previous title when cleared. New items start with `新项目`; edit their title and body directly, and use the delete-item button to remove them. Native input drafts keep their caret while typing; Enter or blur ends the title edit.

```ts
import { createEChartsRenderers } from '@cherry-markdown/milkdown/echarts';
const renderers = createEChartsRenderers();
await cherryMilkdown({ root: '#markdown', value: markdown, renderers });
```

Use `createEChartsRenderers({ transformOption })` to adjust ECharts previews for both fences and table charts. The synchronous callback receives a copy of the generated option and a context with `kind`, `type`, and `source`. Mutate the copy or return a complete option. For a data-only override, assign `series.data` or `dataset.source` on the relevant entries. Markdown stays intact, full redraws run the callback on fresh options, and theme changes preserve the resulting data.

A custom renderer does not require a Milkdown schema change. This renderer matches fences whose language is `custom-chart` and redraws only the affected node after its expanded source changes:

````ts
await cherryMilkdown({
  root: '#markdown',
  value: '```custom-chart\n{"value": 1}\n```',
  renderers: {
    'custom-chart': ({ container, source }) => {
      container.textContent = source;
    },
  },
});
````

```ts
await cherryMilkdown({
  root: '#markdown',
  value: markdown,
  async fileUpload(file, { signal }) {
    const { url } = await upload(file, { signal });
    return url;
  },
});
```

Placing the caret in a link opens compact actions to open, copy, edit or unlink it, styled with Cherry theme tokens. Press `Alt+F10` to focus the link actions, then use Tab to navigate and Escape to return to the editor; Tab retains its usual behavior in the editor. Unlinking preserves text and other formatting and supports undo. Unsaved link fields survive scrolling and viewport resizing. Use `Ctrl/Cmd+K` to edit a link or add one to selected text.

## Styling

The editor mounts an open Shadow Root on a child marked `data-cherry-milkdown` and loads its own stylesheet.

Set these custom properties on your container: `--milkdown-font-family`, `--milkdown-font-size`, `--milkdown-line-height`, `--milkdown-text-color`, `--milkdown-background`, `--milkdown-accent-color` (editing control accents), `--milkdown-highlight-background` (background of `==highlight==`), and `--milkdown-chart-height`. Use a selector such as `#markdown > [data-cherry-milkdown]::part(content)` to style an exposed part. The available parts are `content`, `toolbar` (contextual toolbars), `link-form`, `image-form`, `source` (extension source panel), and `chart` (built-in ECharts mounts).

## Boundaries

Editable code highlighting follows Cherry's language list, including TypeScript, JSON, Python and aliases. Live editing, language selection and copy controls remain available; unknown languages fall back to JavaScript.

- Markdown is the only persistent data format.
- CommonMark/GFM content is structurally edited by Milkdown.
- Cherry-specific syntax uses CherryEngine or a configured renderer. Only syntax with deterministic parsing and serialization is structurally edited; complex and recognized custom blocks use whole-block source editing. Byte-for-byte preservation is not guaranteed for Cherry extensions the adapter does not recognize.
- Cherry Engine and its table-chart addon are imported through package-local adapters that isolate the current published dist paths. Recheck those adapters and Cherry's CSS path when upgrading Cherry.
- Custom renderers may mutate the supplied `container`. Returned HTML strings are sanitized before insertion; do not concatenate untrusted Markdown into executable HTML.
- Selection, link, and image UI belongs to this package and does not call Cherry editor internals.
- The editor loads Cherry's published styles and Milkdown editing styles inside its Shadow Root.
- `mathlive`, `mermaid`, and `echarts` are capability peers. Install the matching dependency when enabling formulas, Mermaid, or ECharts; runtime renderer failures stay isolated to the affected node and report through `onError` without blocking ordinary Markdown.
- Fenced ECharts configuration accepts JSON5 data only and never executes JavaScript. Maps still require consumer-provided map data or a custom renderer.
- `!video[description](url)` and `!audio[description](url)` use native browser playback. Videos accept `{poster=cover-url}`. The original Markdown is editable in the node, and playable formats depend on the browser.
- Standalone table charts keep Milkdown's native GFM table as their editable source of truth; a package-owned derived preview hot-updates from its cells. Cherry-owned compound blocks such as Columns and Tabs remain whole-block renders and whole-block source editors; this package never injects child controls or chart mount points into Cherry-generated DOM.
- Generic drag handles cover top-level paragraphs and blockquotes only. Headings keep Cherry's native anchor interaction; lists and compound Cherry nodes retain selection/cut/paste semantics so their internal controls are not intercepted.

Run the demo with `vp run -F @cherry-markdown/milkdown dev:demo`. The demo builds the workspace packages first and imports the same ESM entry points that npm consumers use. Rerun the command after editing Milkdown package source to rebuild it.

### Table-chart syntax and performance boundaries

Cherry Engine owns table-chart recognition, option parsing and column padding; Milkdown retains live cell editing, selection and undo. Prefer standard JSON such as `:line:{"title":"Trend"}`, without trailing commas. Cherry's deprecated legacy format, such as `:line:{title: My Chart}`, remains supported with upstream warnings. Table options no longer use a separate JSON5 dialect; invalid standard JSON follows Cherry's fallback and diagnostics. Fenced ECharts code still uses Cherry's data-only JSON5 parser and never executes JavaScript.

Cell splitting and escaping follow Cherry: escape a cell pipe as `\|` rather than relying on backticks around a bare pipe. Full parsing runs after debounce and only for the current table; unchanged table nodes and header recognition use caches. Earlier edits retain unrelated chart mounts. Complete Engine parsing costs more than a lightweight splitter, so cold rendering of large tables is not promised to match the former adapter. See [ARCHITECTURE.md](./ARCHITECTURE.md#table-chart-parsing) for compatibility and performance verification.

The public entries expose only `cherryMilkdown` and optional `createEChartsRenderers`. Instances provide `getMarkdown`, `setMarkdown`, `setTheme`, `focus` and `destroy`. Creation options are snapshotted; schema/plugins, raw Editor/View/Engine objects and internal DOM classes are not extension APIs. Use CSS variables, `::part`, renderers and upload callbacks for customization.

PR preview publishing rewrites the internal Cherry dependency to the same commit's preview URL. Installing the Milkdown preview therefore installs its matching Cherry runtime automatically. Stable releases use the exact internal versions generated by the Changesets version PR.

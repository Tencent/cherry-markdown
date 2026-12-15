# Standalone editing helpers

`cherry-markdown/shared.js` and `cherry-markdown/prism.js` are public ESM entries with adjacent TypeScript declarations. They do not create an editor, toolbar or Previewer. Both entries are shipped in the Cherry npm package; consumers need no Cherry source files or build plugins.

The shared entry exports `inlineRules`, `imagePatterns`, `imageLayoutState`, `isValidScheme`, `copyToClip` and `chartLocale`. Inline rules expose immutable `begin`, `content` and `end` strings, with fresh regular expressions owned by each consumer. Image patterns are strings so consumers also own their matching state. `imageLayoutState` returns alignment and decoration flags. URL policy and clipboard operations use Cherry's existing implementations; clipboard calls still require a browser environment. `chartLocale` supplies the default Chinese locale used by the table-chart addon.

The Prism entry exports only `tokenizeCode`. Unknown or empty languages resolve to JavaScript. Tokenization runs the same before/after token hooks used by Prism's HTML highlighter, including embedded-language extensions. The returned tokens contain text, token type, optional aliases and nested content; they expose no editor or rendering instance. The Prism runtime can be imported without browser or Node globals. Its license is included as `PRISM-LICENSE`.

Cherry hooks and these public entries use the same grammar, image helper and highlighting source modules. Add or update semantics in that source once. Do not extract class bodies, copy rules into consumers or expose internal hook classes as an integration API. Cherry's normal bundles include the shared implementation; standalone consumers import the two public entries directly. The existing build targets `shared-esm` and `prism-esm` produce their runtime files.

A package using these entries must declare a Cherry version that publishes them. When introducing or changing this contract, include the appropriate Cherry changeset and update dependent package versions through the version PR. Do not feature-detect an older Cherry build and silently fall back to copied implementations.

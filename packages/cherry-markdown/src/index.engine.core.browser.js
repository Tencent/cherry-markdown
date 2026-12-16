// Keep the extra browser API out of the Node and UMD entry points.
export { default, MenuHookBase, SyntaxHookBase } from './index.engine.core.js';
export { tokenizeCode } from './shared/prism.js';
/** @typedef {import('../types/code-token.js').CodeToken} CodeToken */

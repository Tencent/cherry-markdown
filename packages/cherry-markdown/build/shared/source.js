import { src } from '../entries.js';
import { prismLanguagePlugin } from '../prism.plugin.js';

// Specific platform substitutions must resolve before the catch-all aliases.
export function cherryAliases(overrides = {}) {
  return { ...overrides, '@': src, '@cherry': src };
}

export function cherrySource(overrides = {}, prismOptions = {}) {
  return {
    plugins: [prismLanguagePlugin(prismOptions)],
    resolve: { alias: cherryAliases(overrides) },
  };
}

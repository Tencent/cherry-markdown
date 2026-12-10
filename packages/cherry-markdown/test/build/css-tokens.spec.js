// @vitest-environment node
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import * as sass from 'sass';
import { describe, expect, it } from 'vite-plus/test';

const sassDir = new URL('../../src/sass/', import.meta.url);
const themes = ['default', 'dark', 'abyss', 'green', 'red', 'gray', 'violet', 'blue'];
function themeTokens(css, selector) {
  const tokens = {};
  css.walkRules((rule) => {
    if (rule.selectors.includes(selector)) {
      rule.walkDecls(/^--/, (declaration) => {
        tokens[declaration.prop] = declaration.value;
      });
    }
  });
  return tokens;
}

function compile(entry) {
  return postcss.parse(sass.compile(fileURLToPath(new URL(entry, sassDir))).css);
}

describe('public theme tokens', () => {
  it('ships the same semantic palette in both style entries', () => {
    const editor = compile('index.scss');
    const preview = compile('markdown_pure.scss');
    for (const theme of themes) {
      const selector = `.cherry.theme__${theme}`;
      const palette = themeTokens(editor, selector);
      const previewPalette = themeTokens(preview, selector);
      for (const role of [
        'brand-color', 'brand-color-light', 'text-color-primary', 'text-color-link',
        'text-color-link-hover', 'border-color', 'editor-bg', 'previewer-bg',
        'bg-color-selected', 'editor-line-highlight-bg',
      ]) {
        const token = `--cherry-${role}`;
        expect(palette[token]).toBeTruthy();
        expect(previewPalette[token]).toBe(palette[token]);
      }
    }
  }, 20_000);
});

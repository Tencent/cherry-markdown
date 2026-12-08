import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import postcss from 'postcss';
import { styles } from '../src/generated/cherry-styles.js';

describe('stylesheet ownership', () => {
  it('embeds the actual ProseMirror base stylesheet without unresolved imports', () => {
    const stylesheet = postcss.parse(styles);
    const imports: string[] = [];
    const whitespace: string[] = [];
    stylesheet.walkAtRules('import', (rule) => {
      imports.push(rule.params);
    });
    stylesheet.walkRules((rule) => {
      if (rule.selectors.includes('.ProseMirror'))
        rule.walkDecls('white-space', (declaration) => {
          whitespace.push(declaration.value);
        });
    });
    expect(imports).toEqual([]);
    expect(whitespace).toContain('pre-wrap');
  });
  it('keeps every adapter rule scoped to the Milkdown preview instance', () => {
    const stylesheet = readFileSync(resolve(process.cwd(), 'styles.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*@import[^;]+;\s*$/gm, '');
    const unscoped: string[] = [];

    postcss.parse(stylesheet).walkRules((rule) => {
      for (const selector of rule.selectors) {
        const normalized = selector.trim();
        if (normalized && normalized !== ':host' && !normalized.includes('.cherry-milkdown')) unscoped.push(normalized);
      }
    });

    expect(unscoped).toEqual([]);
  });
});

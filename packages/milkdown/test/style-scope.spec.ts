import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, onTestFinished, vi } from 'vite-plus/test';
import postcss from 'postcss';
import { styles } from '../src/generated/cherry-styles.js';
import { createShadowHost } from '../src/shadow-host.js';

it('shares a pending font load and retries after failure in the same document', async () => {
  const frame = document.body.appendChild(document.createElement('iframe'));
  onTestFinished(() => frame.remove());
  const doc = frame.contentDocument!;
  const error = new Error('font unavailable');
  const load = vi.fn().mockRejectedValueOnce(error).mockResolvedValue({});
  const add = vi.fn();
  Object.defineProperty(frame.contentWindow!, 'FontFace', {
    value: class {
      load = load;
    },
  });
  Object.defineProperty(doc, 'fonts', { value: { add } });

  const attempts = await Promise.allSettled([createShadowHost(doc), createShadowHost(doc)]);
  expect(attempts).toEqual(Array(2).fill({ status: 'rejected', reason: error }));
  expect(load).toHaveBeenCalledTimes(1);
  await createShadowHost(doc);
  await createShadowHost(doc);
  expect(load).toHaveBeenCalledTimes(2);
  expect(add).toHaveBeenCalledOnce();
});

describe('stylesheet ownership', () => {
  const stylesheet = postcss.parse(styles);
  const adapter = postcss.parse(readFileSync(resolve(process.cwd(), 'styles.css'), 'utf8'));

  it('embeds the actual ProseMirror base stylesheet without unresolved imports', () => {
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
  it('resolves Cherry tokens from the embedded root and keeps them in one mapping', () => {
    const available = new Set<string>();
    stylesheet.walkRules((rule) => {
      if (rule.selectors.some((selector) => selector === ':where(.cherry-milkdown)' || selector === '.cherry')) {
        rule.walkDecls(/^--/, ({ prop }) => {
          available.add(prop);
        });
      }
    });
    const issues: string[] = [];
    adapter.walkDecls((declaration) => {
      for (const [, token] of declaration.value.matchAll(/var\(\s*(--[\w-]+)/g)) {
        if (token.startsWith('--milkdown-') || token.startsWith('--cherry-milkdown-')) continue;
        const rule = declaration.parent;
        if (rule?.type !== 'rule' || rule.selector !== '.cherry.cherry-milkdown' || !available.has(token)) {
          issues.push(declaration.toString());
        }
      }
    });
    expect(issues).toEqual([]);
  });

  it('keeps every adapter rule scoped to the Milkdown preview instance', () => {
    const unscoped: string[] = [];

    adapter.walkRules((rule) => {
      for (const selector of rule.selectors) {
        const normalized = selector.trim();
        if (normalized && normalized !== ':host' && !normalized.includes('.cherry-milkdown')) unscoped.push(normalized);
      }
    });

    expect(unscoped).toEqual([]);
  });
});

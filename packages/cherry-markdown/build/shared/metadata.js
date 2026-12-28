import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { imagePatterns as patterns } from '../../src/shared/image-patterns.js';
import locale from '../../src/locales/zh_CN.js';

const source = new URL('../../src/', import.meta.url);

export function chartMessages() {
  const addon = readFileSync(new URL('addons/advance/cherry-table-echarts-plugin.js', source), 'utf8');
  const keys = new Set(Array.from(addon.matchAll(/cherry\.locale\.(\w+)/g), ([, key]) => key));
  if (!keys.size) throw new Error('No chart messages found');
  return Object.fromEntries(
    [...keys].sort().map((key) => {
      if (typeof locale[key] !== 'string') throw new Error(`Missing chart message ${key}`);
      return [key, locale[key]];
    }),
  );
}

// Load the real hook classes without constructing an editor. Only resolve
// Cherry's Vite alias while importing these modules in the build process.
export async function inlineRules() {
  const aliases = registerHooks({
    resolve(id, context, next) {
      if (context.parentURL?.startsWith(source.href) && id.startsWith('@/')) {
        return next(new URL(`${id.slice(2)}.js`, source).href, context);
      }
      return next(id, context);
    },
  });
  try {
    const rules = {};
    for (const name of ['Color', 'BackgroundColor', 'Size', 'Sub', 'Sup', 'Ruby', 'Underline', 'HighLight']) {
      const { default: Hook } = await import(new URL(`core/hooks/${name}.js`, source));
      const { begin, content, end } = Hook.prototype.rule();
      rules[name] = { begin, content, end };
    }
    return rules;
  } finally {
    aliases.deregister();
  }
}

export function imagePatterns() {
  return patterns;
}

import { readFileSync } from 'node:fs';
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

export { inlineRules } from '../../src/utils/regexp.js';

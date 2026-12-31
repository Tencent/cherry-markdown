import { readFileSync } from 'node:fs';
import ts from 'typescript';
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

// These patterns are local to the image methods. Keep the extraction here
// until Cherry can export them without changing the published bundles.
export function imagePatterns() {
  const file = ts.createSourceFile(
    'image.js',
    readFileSync(new URL('utils/image.js', source), 'utf8'),
    ts.ScriptTarget.Latest,
  );
  const methods = new Map();
  function visit(node) {
    if (ts.isMethodDeclaration(node)) {
      const regex = ts.forEachChild(node.body, findRegex);
      if (regex) methods.set(node.name.getText(file), regex);
    } else ts.forEachChild(node, visit);
  }
  function findRegex(node) {
    return ts.isRegularExpressionLiteral(node) ? node.getText(file) : ts.forEachChild(node, findRegex);
  }
  visit(file);
  function pattern(name) {
    if (!methods.has(name)) throw new Error(`Missing image pattern in ${name}`);
    return methods.get(name);
  }
  return {
    size: pattern('processExtendAttributesInAlt'),
    decoration: pattern('$addDecorationStyle'),
    alignment: pattern('$getAlignment'),
  };
}

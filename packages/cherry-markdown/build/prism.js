import { createRequire } from 'node:module';
import { analyze } from 'eslint-scope';
import { parse } from 'espree';
import MagicString from 'magic-string';
// Keep this static so Vite tracks language changes through the shared module.
import languages from './prism-languages.json' with { type: 'json' };

const require = createRequire(import.meta.url);
const prismCore = require.resolve('prismjs/components/prism-core.js').replace(/\\/g, '/');
const prismComponents = prismCore.slice(0, prismCore.lastIndexOf('/') + 1);
const getLoader = require('prismjs/dependencies.js');
const components = require('prismjs/components.json');
const imports = getLoader(components, languages)
  .getIds()
  .map((id) => `import 'prismjs/components/prism-${id}';`)
  .join('\n');

function result(source, filename) {
  return {
    code: source.toString(),
    map: source.generateMap({ source: filename, includeContent: true, hires: true }),
  };
}

// Cherry and Milkdown each supply a default import. Preserve its local name.
export function transformPrismLanguages(code, filename) {
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
  const entry = ast.body.find((node) => node.type === 'ImportDeclaration' && node.source.value === 'prismjs');
  if (!entry) throw new Error(`Missing Prism import in ${filename}`);
  const source = new MagicString(code);
  source.overwrite(entry.source.start, entry.end, `'prismjs/components/prism-core';\n${imports}`);
  return result(source, filename);
}

// Only rewrite free references in Prism core, including during Vite prebundling.
export function transformPrismCore(code, id, isolated = false) {
  const filename = id.split('?')[0].replace(/\\/g, '/');
  // Only the private bundle registers grammars against a module-local core.
  if (isolated) {
    if (filename === prismCore)
      return result(new MagicString(code).prepend('const window = {}, global = window;\n'), filename);
    if (filename.startsWith(prismComponents + 'prism-') && filename.endsWith('.js')) {
      return result(new MagicString(code).prepend("import Prism from './prism-core.js';\n"), filename);
    }
    return null;
  }
  if (filename !== prismCore) return null;
  const ast = parse(code, { ecmaVersion: 'latest', range: true });
  const { globalScope } = analyze(ast, { ecmaVersion: 2024, sourceType: 'script' });
  const source = new MagicString(code);
  for (const { identifier } of globalScope.through) {
    if (identifier.name === 'global') source.overwrite(identifier.start, identifier.end, 'globalThis');
  }
  return result(source, filename);
}

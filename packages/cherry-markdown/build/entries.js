import { globSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';

export const root = resolve(import.meta.dirname, '..');
export const src = resolve(root, 'src');

const base = ['jsdom'];
const engine = [...base, 'mermaid'];
const stream = [...engine, 'codemirror', /^codemirror\//];
const core = [...engine, '@replit/codemirror-vim', 'codemirror', /^codemirror\//];

function browser(id, external, name, umdEntry, formats = ['es', 'umd']) {
  const suffix = id === 'full' ? '' : '.' + id.replaceAll('-', '.');
  const entry = 'index' + suffix + '.js';
  const hooks = ['MenuHookBase', 'SyntaxHookBase'];
  const declaration = {
    entry: entry.slice(0, -3),
    defaultName: name,
    namedExports: id === 'stream' ? ['SyntaxHookBase'] : hooks,
  };
  if (id === 'full' || id === 'core') declaration.namedExports = [...hooks, 'MermaidCodeEngine', 'MermaidPlugin'];
  return formats.map((format) => {
    const umd = format === 'umd';
    return {
      id: id + (umd ? '-umd' : '-esm'),
      entry: resolve(src, umd && umdEntry ? umdEntry : entry),
      file: 'cherry-markdown' + suffix + (umd ? '.js' : '.esm.js'),
      format,
      name: umd ? name : undefined,
      external,
      declaration,
      sourcemap: umd && id === 'full',
    };
  });
}

const [engineCore, engineCoreUmd] = browser('engine-core', engine, 'CherryEngine');
export const mainEntries = [
  ...browser('full', base, 'Cherry', 'index.umd.js'),
  ...browser('core', core, 'Cherry', 'index.core.umd.js', ['umd', 'es']),
  ...browser('engine', engine, 'CherryEngine'),
  engineCore,
  {
    ...engineCore,
    id: 'engine-core-node-esm',
    file: 'cherry-markdown.engine.core.node.js',
    aliases: {
      '@/Sanitizer': resolve(src, 'Sanitizer.node.js'),
      '@/Engine': resolve(src, 'Engine.node.js'),
    },
  },
  engineCoreUmd,
  ...browser('stream', stream, 'Cherry', 'index.stream.umd.js'),
];

export function addonEntries() {
  const dir = resolve(src, 'addons');
  return globSync('**/*-plugin.js', { cwd: dir })
    .sort()
    .flatMap((entry) => {
      const id = entry.replaceAll('\\', '/').slice(0, -3);
      const baseName = basename(id);
      const name = baseName
        .split('-')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('');
      return ['es', 'umd'].map((format) => ({
        id,
        entry: resolve(dir, entry),
        format,
        file: baseName + (format === 'es' ? '.esm.js' : '.js'),
        name,
        outDir: resolve(root, 'dist/addons', dirname(id)),
      }));
    });
}

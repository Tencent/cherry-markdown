import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { root } from '../entries.js';
import { transformPrismCore, transformPrismLanguages } from '../prism.js';

const require = createRequire(import.meta.url);

export async function bundleHelpers(workingDir) {
  const result = await build({
    absWorkingDir: workingDir,
    entryPoints: [resolve(import.meta.dirname, 'helpers.js')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    legalComments: 'inline',
  });
  return result.outputFiles[0].text;
}

export async function bundlePrism(workingDir) {
  const entry = await transformPrismLanguages(
    "import Prism from 'prismjs'; Prism.manual = true; export default Prism;",
    'cherry-prism-entry.js',
  );
  if (!entry?.code) throw new Error('Cherry Prism language loading produced no entry.');
  const result = await build({
    absWorkingDir: workingDir,
    stdin: { contents: entry.code, resolveDir: root, sourcefile: 'cherry-prism-entry.js' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    legalComments: 'inline',
    plugins: [
      {
        name: 'cherry-prism-runtime',
        setup(builder) {
          // Reuse Cherry's scoped globalThis compatibility transform. Nothing
          // from the Cherry editor or its build plugins enters the output.
          builder.onLoad({ filter: /[/\\]prism-core\.js$/ }, async ({ path }) => {
            const source = readFileSync(path, 'utf8');
            const transformed = await transformPrismCore(source, path);
            return { contents: transformed?.code ?? source, loader: 'js' };
          });
        },
      },
    ],
  });
  return `// Generated from Cherry Prism configuration by sync-cherry-prism.mjs. Do not edit.
/*! PrismJS license:
${readFileSync(require.resolve('prismjs/LICENSE'), 'utf8')}
*/
${result.outputFiles[0].text}`;
}

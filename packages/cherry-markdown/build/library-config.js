import { resolve } from 'node:path';
import { createLibraryBuild } from '../../../build/library.mjs';
import { root } from './entries.js';
import { legacyUmdPlugin } from './legacy-umd.plugin.js';
import { cherryAliases, cherrySource } from './shared/source.js';
import { getBuildVersion } from './revision.js';

const buildEnv = () => JSON.stringify(process.env.NODE_ENV || 'production');

export function addonConfig(target) {
  const { format, name, file, outDir } = target;
  return createLibraryBuild(
    { root, ...target },
    {
      define: { BUILD_ENV: buildEnv() },
      resolve: { alias: cherryAliases(target.aliases) },
      plugins: format === 'umd' ? [legacyUmdPlugin()] : [],
      build: {
        outDir,
        rolldownOptions: { output: { format, name, entryFileNames: file } },
      },
    },
  );
}

export function mainConfig(target, { fast = false, isolatedPrism = false } = {}) {
  const { external, format, sourcemap } = target;
  const umd = format === 'umd';
  const fullUmd = target.id === 'full-umd';
  const { plugins, resolve: resolution } = cherrySource(target.aliases, { isolated: isolatedPrism });
  if (umd) plugins.push(legacyUmdPlugin({ sourceMaps: sourcemap }));
  return createLibraryBuild(
    { root, ...target },
    {
      plugins,
      define: {
        BUILD_ENV: buildEnv(),
        'process.env.BUILD_VERSION': JSON.stringify(getBuildVersion(process.env.NODE_ENV)),
        'process.env.NODE_ENV': buildEnv(),
      },
      resolve: resolution,
      build: {
        minify: fullUmd ? false : 'oxc',
        ...(fast ? { outDir: resolve(root, 'node_modules/.cache/cherry-esm') } : {}),
        sourcemap,
        rolldownOptions: {
          // Module registration side effects are part of the published API.
          treeshake: false,
          external,
          output: {
            // Vite disables compact codegen for ESM libraries. Keep annotations and
            // module registration intact while removing unnecessary whitespace.
            minify: fullUmd
              ? undefined
              : {
                  codegen: true,
                  mangle: true,
                  compress: {
                    target: 'es2015',
                    treeshake: { manualPureFunctions: ['console.log', 'console.info'] },
                  },
                },
            exports: 'named',
            generatedCode: { preset: 'es5' },
            globals: umd && external.includes('mermaid') ? { mermaid: 'mermaid' } : {},
          },
        },
      },
    },
  );
}

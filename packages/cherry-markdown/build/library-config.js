import { resolve } from 'node:path';
import { createLibraryBuild } from '../../../build/library.mjs';
import { root, src } from './entries.js';
import { legacyUmdPlugin } from './legacy-umd.plugin.js';
import { prismLanguagePlugin } from './prism.plugin.js';
import { getBuildVersion } from './revision.js';

function common(target) {
  return {
    define: { BUILD_ENV: JSON.stringify(process.env.NODE_ENV || 'production') },
    resolve: { alias: { ...target.aliases, '@': src, '@cherry': src } },
  };
}

export function addonConfig(target, { transforms } = {}) {
  const { format, name, file, outDir } = target;
  return createLibraryBuild(
    { root, ...target },
    {
      ...common(target),
      plugins: format === 'umd' ? [legacyUmdPlugin({ transforms })] : [],
      build: {
        outDir,
        rolldownOptions: { output: { format, name, entryFileNames: file } },
      },
    },
  );
}

export function mainConfig(target, { fast = false, transforms } = {}) {
  const { external, format, sourcemap } = target;
  const umd = format === 'umd';
  const fullUmd = target.id === 'full-umd';
  const { define, resolve: resolution } = common(target);
  return createLibraryBuild(
    { root, ...target },
    {
      plugins: [prismLanguagePlugin(), ...(umd ? [legacyUmdPlugin({ transforms, compact: !fullUmd, sourceMaps: sourcemap })] : [])],
      define: {
        ...define,
        'process.env.BUILD_VERSION': JSON.stringify(getBuildVersion(process.env.NODE_ENV)),
        'process.env.NODE_ENV': define.BUILD_ENV,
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

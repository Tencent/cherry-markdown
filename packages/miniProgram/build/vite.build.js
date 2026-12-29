import { build } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { miniProgramSource } from './source.js';
import { createLibraryBuild } from '../../../build/library.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

await build(
  createLibraryBuild(
    { root, entry: resolve(root, 'src/index.js'), file: 'miniProgram.esm.js', format: 'es' },
    {
      ...miniProgramSource,
      define: {
        BUILD_ENV: JSON.stringify(process.env.NODE_ENV || 'production'),
      },
      build: {
        rolldownOptions: {
          external: ['mermaid', 'codemirror', /^codemirror\//],
          output: {
            format: 'es',
            entryFileNames: 'miniProgram.esm.js',
            exports: 'named',
          },
        },
      },
    },
  ),
);

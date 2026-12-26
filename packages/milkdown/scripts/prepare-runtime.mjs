import { copyFile, mkdir } from 'node:fs/promises';

await Promise.all([
  import('./sync-chart-locale.mjs'),
  import('./sync-cherry-helpers.mjs'),
  import('./sync-cherry-prism.mjs'),
]);

// tsc emits the TypeScript sources. Only the prebuilt runtimes need copying.
const dist = new URL('../dist/generated/', import.meta.url);
await mkdir(dist, { recursive: true });
for (const name of ['cherry-helpers', 'cherry-prism']) {
  for (const extension of ['js', 'd.ts']) {
    const file = name + '.' + extension;
    await copyFile(new URL('../src/generated/' + file, import.meta.url), new URL(file, dist));
  }
}

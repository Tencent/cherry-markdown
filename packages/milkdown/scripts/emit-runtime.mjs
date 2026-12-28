import { copyFile, mkdir } from 'node:fs/promises';

// TypeScript emits the syntax and locale data. Ship the standalone browser
// modules and their declarations under the same relative import paths.
const dist = new URL('../dist/generated/', import.meta.url);
await mkdir(dist, { recursive: true });
for (const name of ['cherry-helpers', 'cherry-prism']) {
  for (const extension of ['js', 'd.ts']) {
    const file = `${name}.${extension}`;
    await copyFile(new URL(`../src/generated/${file}`, import.meta.url), new URL(file, dist));
  }
}

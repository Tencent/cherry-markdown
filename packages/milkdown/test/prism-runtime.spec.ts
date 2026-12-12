import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, it } from 'vite-plus/test';

it('loads the published Cherry tokenization runtime without browser or Node globals', () => {
  const result = execFileSync(
    process.execPath,
    [
      '--experimental-vm-modules',
      resolve('test/helpers/prism-runtime.mjs'),
      resolve('../cherry-markdown/dist/cherry-markdown.prism.esm.js'),
    ],
    { encoding: 'utf8', timeout: 10_000 },
  );
  expect(result).toContain('Verified standalone Prism languages');
});

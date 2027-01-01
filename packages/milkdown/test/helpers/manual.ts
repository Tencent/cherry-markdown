import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const fullManual = readFileSync(
  resolve(import.meta.dirname, '../../../../examples/assets/markdown/index.md'),
  'utf8',
);

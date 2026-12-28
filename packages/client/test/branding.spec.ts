import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('preserves the macOS icon binary through checkout', () => {
  const icon = readFileSync(new URL('../src-tauri/icons/icon.icns', import.meta.url));
  expect(icon.toString('ascii', 0, 4)).toBe('icns');
  expect(icon.readUInt32BE(4)).toBe(icon.length);
});

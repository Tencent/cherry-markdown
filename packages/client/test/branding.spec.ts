import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

it('keeps the desktop package and locked client version in sync', () => {
  const { version } = JSON.parse(read('../package.json'));
  const config = JSON.parse(read('../src-tauri/tauri.conf.json'));
  expect(config.version).toBe(version);
  for (const file of ['Cargo.toml', 'Cargo.lock']) {
    const pkg = read(`../src-tauri/${file}`)
      .split(/^\[+/m)
      .find((part) => part.includes('name = "cherry-markdown-client"'));
    expect(pkg).toContain(`version = "${version}"`);
  }
});

it('preserves the macOS icon binary through checkout', () => {
  const icon = readFileSync(new URL('../src-tauri/icons/icon.icns', import.meta.url));
  expect(icon.toString('ascii', 0, 4)).toBe('icns');
  expect(icon.readUInt32BE(4)).toBe(icon.length);
});

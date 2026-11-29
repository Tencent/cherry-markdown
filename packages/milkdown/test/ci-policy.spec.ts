import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vite-plus/test';

it('fails CI when a browser-free probe passes only on retry', () => {
  const root = mkdtempSync(join(tmpdir(), 'milkdown-ci-policy-'));
  const require = createRequire(resolve(import.meta.dirname, '../package.json'));
  try {
    writeFileSync(
      join(root, 'probe.spec.mjs'),
      `
import { test, expect } from ${JSON.stringify(pathToFileURL(join(dirname(require.resolve('@playwright/test/package.json')), 'index.mjs')).href)};
test('intentional flake', ({}, info) => expect(info.retry).toBeGreaterThan(0));
`,
    );
    writeFileSync(
      join(root, 'policy.config.mjs'),
      `
import source from ${JSON.stringify(pathToFileURL(resolve(import.meta.dirname, '../playwright.config.ts')).href)};
export default {
  testDir: '.', testMatch: 'probe.spec.mjs', workers: 1, reporter: 'line',
  retries: source.retries, failOnFlakyTests: source.failOnFlakyTests,
  outputDir: ${JSON.stringify(join(root, 'results'))},
};
`,
    );
    const cli = join(dirname(require.resolve('playwright/package.json')), 'cli.js');
    const result = spawnSync(process.execPath, [cli, 'test', '--config', join(root, 'policy.config.mjs')], {
      env: { ...process.env, CI: '1', FORCE_COLOR: '0' },
      encoding: 'utf8',
      timeout: 20_000,
    });
    expect(result.error).toBeUndefined();
    expect(result.stdout + result.stderr).toContain('1 flaky');
    expect(result.status).toBe(1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30_000);

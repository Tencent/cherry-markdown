import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, it } from 'vite-plus/test';
import workspace from '../../../package.json';
import manifest from '../package.json';

it('prepares Cherry before building Milkdown from the workspace root', () => {
  expect(workspace.scripts['build:milkdown']).toMatch(/build:cherry-runtime\s*&&.*\sbuild$/);
});

it('packs the public entries, private engine and Shadow DOM styles with their runtime dependencies', () => {
  const output = execSync('npm pack --dry-run --json --ignore-scripts --workspaces=false', {
    cwd: resolve(import.meta.dirname, '..'),
    encoding: 'utf8',
    stdio: 'pipe',
  });
  const [pack]: { files: { path: string }[] }[] = JSON.parse(output);
  const files = new Set(pack.files.map(({ path }) => path));
  for (const entry of [manifest.exports['.'], manifest.exports['./echarts']]) {
    expect(files).toContain(entry.import.slice(2));
    expect(files).toContain(entry.types.slice(2));
  }
  expect(files).toContain(manifest.imports['#engine'].slice(2));
  expect(files).toContain('dist/generated/cherry-styles.js');
  expect(manifest.exports).not.toHaveProperty(['./style.css']);
  expect(files).not.toContain('styles.css');
  for (const name of ['cherry-markdown', '@milkdown/kit'] as const) {
    expect(manifest.dependencies[name]).toMatch(/^\d+\.\d+\.\d+$/);
  }
});

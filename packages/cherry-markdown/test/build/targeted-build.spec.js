// @vitest-environment node
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { runBuild as run } from '../../build/run-build.js';
import { mkdirSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';

vi.mock('vite', async (importOriginal) => ({
  ...(await importOriginal()),
  build: vi.fn(async () => ({ output: [] })),
}));
vi.mock('node:fs', async (importOriginal) => ({ ...(await importOriginal()), mkdirSync: vi.fn() }));

const root = fileURLToPath(new URL('../../', import.meta.url));
const filenames = () => build.mock.calls.map(([config]) => config.build.lib.fileName()).sort();
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NODE_ENV', 'production');
});
afterEach(() => vi.unstubAllEnvs());

it('preserves all eleven main JS outputs', async () => {
  await run('main');
  expect(filenames()).toEqual([
    'cherry-markdown.core.esm.js',
    'cherry-markdown.core.js',
    'cherry-markdown.engine.core.esm.js',
    'cherry-markdown.engine.core.js',
    'cherry-markdown.engine.core.node.js',
    'cherry-markdown.engine.esm.js',
    'cherry-markdown.engine.js',
    'cherry-markdown.esm.js',
    'cherry-markdown.js',
    'cherry-markdown.stream.esm.js',
    'cherry-markdown.stream.js',
  ]);
});

it('reuses module transforms only for identical source and id in one build', async () => {
  await run('main', ['--formats=umd']);
  const [first, second] = build.mock.calls.map(([config]) => config.plugins.at(-1));
  const original = await first.transform('const value = 1;', 'fixture.js');
  expect(await second.transform('const value = 1;', 'fixture.js')).toBe(original);
  expect(await second.transform('const value = 1;', 'other.js')).not.toBe(original);
  expect((await second.transform('const value = 2;', 'fixture.js')).code).toContain('2');
});

it('runs the complete release plan once, with the same configs as the separate commands', async () => {
  await run('release', []);
  const configs = () =>
    build.mock.calls.map(([config]) => ({
      ...config,
      plugins: config.plugins.map(({ name }) => name),
      build: { ...config.build, lib: { ...config.build.lib, fileName: config.build.lib.fileName() } },
    }));
  const combined = configs();
  expect(combined).toHaveLength(25);
  build.mockClear();
  await run('addons', []);
  await run('main', []);
  expect(combined).toEqual(configs());
});

it('selects addon and main entries in a single command', async () => {
  await run('release', ['--targets=engine-core-esm,advance/cherry-table-echarts-plugin', '--formats=es']);
  expect(filenames()).toEqual(['cherry-markdown.engine.core.esm.js', 'cherry-table-echarts-plugin.esm.js']);
});

it('isolates fast Oxc output from the published files', async () => {
  await run('fast', []);
  expect(build).toHaveBeenCalledTimes(6);
  for (const [config] of build.mock.calls) {
    expect(config.build.minify).toBe('oxc');
    expect(config.build.terserOptions).toBeUndefined();
    expect(config.build.lib.formats).toEqual(['es']);
    expect(config.build.outDir).toBe(resolve(root, 'node_modules/.cache/cherry-esm'));
  }
});

it('builds only the public Engine ESM needed by Milkdown', async () => {
  await run('main', ['--targets=engine-core-esm']);
  expect(filenames()).toEqual(['cherry-markdown.engine.core.esm.js']);
  expect(build.mock.calls[0][0].build.lib.entry).toBe(resolve(root, 'src/index.engine.core.js'));
  expect(build.mock.calls[0][0].build.rolldownOptions.treeshake).toBe(false);
});

it('builds only the two public ECharts addon ESM entries needed by Milkdown', async () => {
  await run('addons', [
    '--targets=advance/cherry-table-echarts-plugin,advance/cherry-codeblock-echarts-plugin',
    '--formats=es',
  ]);
  expect(filenames()).toEqual(['cherry-codeblock-echarts-plugin.esm.js', 'cherry-table-echarts-plugin.esm.js']);
  for (const [config] of build.mock.calls) {
    expect(config.build.lib.formats).toEqual(['es']);
    expect(config.build.outDir).toBe(resolve(root, 'dist/addons/advance'));
  }
});

it.each([
  ['unknown', []],
  ['release', ['--targets=advance/cherry-table-echarts-plugin,typo']],
  ['fast', ['--formats=umd']],
  ['fast', ['--targets=full-umd']],
  ['main', ['--targets=engine-core-esm,typo']],
  ['main', ['--targets=']],
  ['main', ['--targets=engine-core-esm', '--formats=umd']],
  ['main', ['--target=engine-core-esm']],
  ['addons', ['--targets=advance/cherry-table-echarts-plugin', '--formats=cjs']],
  ['addons', ['--targets=typo']],
])('rejects invalid build selections before writing any output (%#)', async (entry, args) => {
  await expect(run(entry, args)).rejects.toThrow();
  expect(build).not.toHaveBeenCalled();
  expect(mkdirSync).not.toHaveBeenCalled();
});

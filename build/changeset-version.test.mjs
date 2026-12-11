import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { prepareCoreReleases } from './changeset-version.mjs';

const require = createRequire(import.meta.url);
const script = fileURLToPath(new URL('./changeset-version.mjs', import.meta.url));
const core = 'cherry-markdown';
const client = '@cherry-markdown/client';
const plugin = 'cherry-markdown-vscode-plugin';

function fixture(t, changesets = {}) {
  const cwd = mkdtempSync(resolve(tmpdir(), 'cherry-release-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (path, content) => {
    mkdirSync(dirname(resolve(cwd, path)), { recursive: true });
    writeFileSync(resolve(cwd, path), typeof content === 'string' ? content : JSON.stringify(content));
  };
  write('package.json', { name: 'release-fixture', private: true, workspaces: ['packages/*'] });
  write('.changeset/config.json', {
    baseBranch: 'main',
    changelog: ['@changesets/changelog-git', {}],
    commit: false,
    access: 'public',
    fixed: [],
    linked: [],
    updateInternalDependencies: 'patch',
  });
  write('packages/core/package.json', { name: core, version: '0.11.14' });
  write('packages/client/package.json', { name: client, version: '0.5.4', dependencies: { [core]: '*' } });
  write('packages/plugin/package.json', { name: plugin, version: '0.4.0', devDependencies: { [core]: '*' } });
  write('packages/other/package.json', { name: 'unrelated-package', version: '2.0.0' });
  for (const [id, releases] of Object.entries(changesets)) {
    write(
      `.changeset/${id}.md`,
      `---\n${Object.entries(releases)
        .map(([name, type]) => `'${name}': ${type}`)
        .join('\n')}\n---\n\nfix: ${id}\n`,
    );
  }
  symlinkSync(resolve(dirname(require.resolve('@changesets/cli/package.json')), '../..'), resolve(cwd, 'node_modules'));
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd, stdio: 'pipe' });
  git('init', '-b', 'main');
  git('add', 'package.json', 'packages', '.changeset');
  git('-c', 'user.name=Release Test', '-c', 'user.email=release@example.test', 'commit', '-m', 'fixture');
  return {
    cwd,
    run: () => execFileSync(process.execPath, [script], { cwd, stdio: 'pipe' }),
    version: (name) => JSON.parse(readFileSync(resolve(cwd, `packages/${name}/package.json`), 'utf8')).version,
    read: (path) => readFileSync(resolve(cwd, path), 'utf8'),
    write,
  };
}

for (const [type, nextCore] of [
  ['patch', '0.11.15'],
  ['minor', '0.12.0'],
  ['major', '1.0.0'],
]) {
  test(`core ${type} releases both applications with their own patch versions`, (t) => {
    const f = fixture(t, { first: { [core]: type }, second: { [core]: 'patch' } });
    f.run();
    assert.equal(f.version('core'), nextCore);
    assert.equal(f.version('client'), '0.5.5');
    assert.equal(f.version('plugin'), '0.4.1');
    assert.equal(f.version('other'), '2.0.0');
    for (const name of ['client', 'plugin']) {
      const log = f.read(`packages/${name}/CHANGELOG.md`);
      assert.match(log, /fix: first/);
      assert.match(log, /fix: second/);
    }
    // A second invocation with no pending changesets must not bump again.
    f.run();
    assert.equal(f.version('client'), '0.5.5');
    assert.equal(f.version('plugin'), '0.4.1');
  });
}

test('explicit application minor and major releases take precedence', (t) => {
  const f = fixture(t, {
    core: { [core]: 'patch', [plugin]: 'major' },
    client: { [client]: 'minor' },
  });
  f.run();
  assert.equal(f.version('core'), '0.11.15');
  assert.equal(f.version('client'), '0.6.0');
  assert.equal(f.version('plugin'), '1.0.0');
});

test('application-only releases do not release core or the other application', (t) => {
  const f = fixture(t, { client: { [client]: 'patch' } });
  f.run();
  assert.equal(f.version('core'), '0.11.14');
  assert.equal(f.version('client'), '0.5.5');
  assert.equal(f.version('plugin'), '0.4.0');
});

test('preparation preserves summaries, line endings and explicit declarations and is idempotent', async (t) => {
  const f = fixture(t);
  const source = `---\r\n"${core}": patch\r\n'${client}': minor\r\n---\r\n\r\nfix: 原有描述\r\n\r\n- 原有详情\r\n`;
  f.write('.changeset/core.md', source);
  await prepareCoreReleases(f.cwd);
  const prepared = f.read('.changeset/core.md');
  assert.equal(prepared, source.replace('\r\n---\r\n', `\r\n'${plugin}': patch\r\n---\r\n`));
  await prepareCoreReleases(f.cwd);
  assert.equal(f.read('.changeset/core.md'), prepared);
});

test('no pending changesets leaves all versions unchanged', (t) => {
  const f = fixture(t);
  f.run();
  assert.equal(f.version('core'), '0.11.14');
  assert.equal(f.version('client'), '0.5.4');
  assert.equal(f.version('plugin'), '0.4.0');
});

import { expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { publish, stage } from '../scripts/client-release.js';

const version = '0.10.0';
const targets = ['windows-aarch64', 'windows-x86_64', 'linux-x86_64', 'darwin-aarch64', 'darwin-x86_64'];

function bundles(root: string) {
  for (const target of targets) {
    const bundle = join(root, 'bundles', target);
    const pairs = {
      windows: [`nsis/Cherry ${target}-setup.exe`, `msi/${target}.msi`],
      darwin: ['macos/Cherry Markdown.app/Contents/MacOS/cherry', `dmg/${target}.dmg`],
      linux: ['appimage/Cherry.AppImage', 'deb/Cherry.deb'],
    };
    const [primary, extra] = pairs[target.split('-')[0] as keyof typeof pairs];
    for (const path of [primary, extra]) {
      mkdirSync(join(bundle, path, '..'), { recursive: true });
      writeFileSync(join(bundle, path), target);
    }
    const dir = join(root, target);
    stage(bundle, target, version, dir);
    const file = readdirSync(dir).find((name) => /\.(exe|gz|AppImage)$/.test(name))!;
    writeFileSync(join(dir, `${file}.sig`), target);
  }
}

it('publishes all five targets, recovers from a failed manifest upload and protects completed releases', () => {
  const root = mkdtempSync(join(tmpdir(), 'cherry-release-'));
  const files = new Map<string, Buffer>();
  const api = {
    read: () => ({
      tag_name: `@cherry-markdown/client@${version}`,
      body: 'notes',
      published_at: '2026-01-01T00:00:00Z',
      assets: [...files].map(([name, data]) => ({
        name,
        size: data.length,
        state: data.length ? 'uploaded' : 'starter',
        browser_download_url: `https://github.com/test/${name}`,
      })),
    }),
    fetch: ({ name }: { name: string }) => files.get(name),
    remove: vi.fn(({ name }: { name: string }) => files.delete(name)),
    upload: vi.fn((paths: string[]) => {
      for (const file of paths) files.set(basename(file), readFileSync(file));
    }),
  };
  const verify = (file: string, signature: string) => {
    if (!file.includes(signature) || !signature) throw new Error('Invalid signature');
  };
  try {
    bundles(root);
    expect(() => publish(root, '0.9.0', api, verify)).toThrow();
    expect(() =>
      publish(root, version, api, () => {
        throw new Error('Bad signature');
      }),
    ).toThrow();
    expect(api.upload).not.toHaveBeenCalled();
    api.upload.mockImplementationOnce((paths: string[]) => {
      files.set(basename(paths[0]), readFileSync(paths[0]));
      throw new Error('Interrupted');
    });
    expect(() => publish(root, version, api, verify)).toThrow('Interrupted');
    expect(files.has('latest.json')).toBe(false);
    files.set('latest.json', Buffer.alloc(0));
    publish(root, version, api, verify);
    expect(api.remove).toHaveBeenCalledTimes(1);
    expect(api.upload.mock.calls.map(([paths]) => paths.length)).toEqual([15, 14, 1]);
    const result = JSON.parse(files.get('latest.json')!.toString());
    expect(Object.keys(result.platforms).sort()).toEqual([...targets].sort());
    for (const target of targets) {
      expect(result.platforms[target].signature).toBe(target);
      expect(result.platforms[target].url).toContain('https://github.com/test/');
    }
    expect(result.platforms['darwin-aarch64'].url).not.toBe(result.platforms['darwin-x86_64'].url);
    publish(root, version, api, verify);
    expect(api.upload).toHaveBeenCalledTimes(3);
    files.set('Cherry.AppImage', Buffer.from('different build'));
    expect(() => publish(root, version, api, verify)).toThrow('Conflicting asset');
    files.delete('Cherry.AppImage');
    expect(() => publish(root, version, api, verify)).toThrow('Published release missing');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

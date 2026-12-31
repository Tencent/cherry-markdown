import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const targets = {
  'darwin-aarch64': ['macos', '.app.tar.gz', 'dmg', '.dmg'],
  'darwin-x86_64': ['macos', '.app.tar.gz', 'dmg', '.dmg'],
  'windows-aarch64': ['nsis', '.exe', 'msi', '.msi'],
  'windows-x86_64': ['nsis', '.exe', 'msi', '.msi'],
  'linux-x86_64': ['appimage', '.AppImage', 'deb', '.deb'],
};

function one(dir, suffix) {
  const matches = readdirSync(dir).filter((name) => name.endsWith(suffix));
  if (matches.length !== 1) throw new Error(`Expected one ${suffix} in ${dir}`);
  return matches[0];
}

// macOS 的 .app.tar.gz 在两个构建任务中同名，上传前显式区分架构。
export function stage(bundle, target, version, out) {
  const [dir, suffix, extraDir, extraSuffix] = targets[target];
  mkdirSync(out, { recursive: true });
  const path = join(bundle, dir);
  if (dir === 'macos') {
    const archive = join(out, `Cherry.Markdown_${version}_${target}${suffix}`);
    execFileSync('tar', ['-czf', archive, '-C', path, one(path, '.app')], {
      env: { ...process.env, COPYFILE_DISABLE: '1' },
    });
  } else {
    const source = one(path, suffix);
    copyFileSync(join(path, source), join(out, source.replaceAll(' ', '.')));
  }
  const extra = one(join(bundle, extraDir), extraSuffix);
  copyFileSync(join(bundle, extraDir, extra), join(out, extra.replaceAll(' ', '.')));
}

export function manifest(root, version, release) {
  if (release.tag_name !== `@cherry-markdown/client@${version}`) throw new Error('Unexpected release');
  const platforms = {};
  const assets = new Map(
    release.assets.filter((a) => a.state === 'uploaded').map((a) => [a.name, a.browser_download_url]),
  );
  const names = new Set();
  for (const [target, [, suffix, , extraSuffix]] of Object.entries(targets)) {
    const dir = join(root, target);
    const name = one(dir, suffix);
    for (const file of [name, `${name}.sig`, one(dir, extraSuffix)]) {
      if (names.has(file)) throw new Error(`Duplicate asset ${file}`);
      if (!assets.get(file)?.startsWith('https://github.com/')) throw new Error(`Missing asset ${file}`);
      names.add(file);
    }
    const signature = readFileSync(join(dir, `${name}.sig`), 'utf8').trim();
    if (!signature) throw new Error('Missing signature');
    platforms[target] = { url: assets.get(name), signature };
  }
  return { version, notes: release.body || '', pub_date: release.published_at, platforms };
}

function github(repo, tag) {
  const gh = (...args) => execFileSync('gh', args, { maxBuffer: 160 * 1024 * 1024 });
  const assetPath = (asset) => `repos/${repo}/releases/assets/${asset.id}`;
  return {
    read: () => JSON.parse(gh('api', `repos/${repo}/releases/tags/${encodeURIComponent(tag)}`)),
    fetch: (asset) => gh('api', '-H', 'Accept: application/octet-stream', assetPath(asset)),
    remove: (asset) => gh('api', '--method', 'DELETE', assetPath(asset)),
    upload: (paths) => gh('release', 'upload', tag, ...paths),
  };
}

function verify(file, signature) {
  writeFileSync('updater.minisig', Buffer.from(signature, 'base64'));
  execFileSync('minisign', ['-V', '-p', 'updater.pub', '-m', file, '-x', 'updater.minisig']);
}

const digest = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;

export function publish(root, version, api, verifySignature = verify) {
  const tag = `@cherry-markdown/client@${version}`;
  const release = api.read();
  if (release.tag_name !== tag) throw new Error('Unexpected release');
  const assets = new Map(release.assets.map((asset) => [asset.name, asset]));
  const index = assets.get('latest.json');
  const complete = index?.state === 'uploaded' && index.size > 0;
  const missing = [];
  const stale = [];
  const names = new Set();
  const expected = new Map();

  // 重跑时优先使用 GitHub 的摘要。旧附件可能没有 digest，此时下载核对。
  function collect(file) {
    const name = basename(file);
    if (names.has(name)) throw new Error(`Duplicate asset ${name}`);
    names.add(name);
    const asset = assets.get(name);
    const hash = digest(readFileSync(file));
    expected.set(name, hash);
    if (asset?.state === 'uploaded' && asset.size > 0) {
      if ((asset.digest || digest(api.fetch(asset))) !== hash) throw new Error(`Conflicting asset ${name}`);
      return;
    }
    if (complete) throw new Error(`Published release missing ${name}`);
    if (asset) {
      if (asset.state !== 'starter') throw new Error(`Unexpected asset state for ${name}`);
      stale.push(asset);
    }
    missing.push(file);
  }

  for (const [target, [, suffix, , extraSuffix]] of Object.entries(targets)) {
    const dir = join(root, target);
    const file = join(dir, one(dir, suffix));
    const sig = `${file}.sig`;
    collect(file);
    collect(join(dir, one(dir, extraSuffix)));
    const uploaded = assets.get(basename(sig));
    // 相同文件再次签名时，受信任时间戳可能不同。只复用能验证本地原包的远端签名。
    if (uploaded?.state === 'uploaded' && uploaded.size > 0) {
      writeFileSync(sig, api.fetch(uploaded));
    }
    verifySignature(file, readFileSync(sig, 'utf8').trim());
    collect(sig);
  }
  if (complete) {
    const published = JSON.parse(api.fetch(index));
    const current = manifest(root, version, release);
    if (published.version !== version || !isDeepStrictEqual(published.platforms, current.platforms)) {
      throw new Error('Published manifest differs');
    }
    return;
  }
  if (index && index.state !== 'starter') throw new Error('Invalid existing manifest');
  if (index) stale.push(index);
  for (const asset of stale) api.remove(asset);
  if (missing.length) api.upload(missing);

  const refreshed = api.read();
  for (const asset of refreshed.assets) {
    const hash = expected.get(asset.name);
    if (hash && (asset.digest || digest(api.fetch(asset))) !== hash) throw new Error(`Upload mismatch: ${asset.name}`);
  }
  const result = manifest(root, version, refreshed);
  const file = join(root, 'latest.json');
  writeFileSync(file, JSON.stringify(result, null, 2));
  api.upload([file]);
  const final = api.read().assets.find((a) => a.name === 'latest.json');
  if (final?.state !== 'uploaded' || !isDeepStrictEqual(JSON.parse(api.fetch(final)), result)) {
    throw new Error('Manifest upload incomplete');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { BUNDLE_DIR, CLIENT_VERSION: version, GITHUB_REPOSITORY: repo } = process.env;
  if (!version || JSON.parse(readFileSync('packages/client/package.json')).version !== version) {
    throw new Error('Version mismatch');
  }
  switch (process.argv[2]) {
    case 'stage':
      stage(BUNDLE_DIR, process.argv[3], version, 'release-assets');
      break;
    case 'publish': {
      const { plugins } = JSON.parse(readFileSync('packages/client/src-tauri/tauri.conf.json'));
      writeFileSync('updater.pub', Buffer.from(plugins.updater.pubkey, 'base64'));
      publish('client-release', version, github(repo, `@cherry-markdown/client@${version}`));
      break;
    }
    default:
      throw new Error('Unknown release step');
  }
}

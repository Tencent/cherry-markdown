#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const { version } = JSON.parse(read('../package.json'));
if (!version) throw new Error('package.json 缺少版本号');

const config = '../src-tauri/tauri.conf.json';
const manifest = '../src-tauri/Cargo.toml';
const lock = '../src-tauri/Cargo.lock';

// 仅替换客户端自身的版本，保留依赖、缩进和换行。
function replaceVersion(file, pattern) {
  const content = read(file);
  if (!pattern.test(content)) throw new Error(`无法定位客户端版本: ${file}`);
  return content.replace(pattern, (_, prefix) => `${prefix + version}"`);
}

const rawConfig = read(config);
const tauri = JSON.parse(rawConfig);
const updates = [
  [config, tauri.version === version ? rawConfig : `${JSON.stringify({ ...tauri, version }, null, 2)}\n`],
  [manifest, replaceVersion(manifest, /^(\[package\]\r?\nname = "cherry-markdown-client"\r?\nversion = ")[^"]+"/m)],
  [lock, replaceVersion(lock, /^(\[\[package\]\]\r?\nname = "cherry-markdown-client"\r?\nversion = ")[^"]+"/m)],
];

for (const [file, content] of updates) {
  if (read(file) !== content) writeFileSync(new URL(file, import.meta.url), content);
}
console.log(`Cherry Markdown v${version}`);

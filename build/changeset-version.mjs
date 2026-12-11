import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import readChangesets from '@changesets/read';

const require = createRequire(import.meta.url);
const corePackage = 'cherry-markdown';
const bundledApplications = ['@cherry-markdown/client', 'cherry-markdown-vscode-plugin'];

export async function prepareCoreReleases(cwd) {
  const changesets = await readChangesets(cwd);
  for (const changeset of changesets) {
    if (!changeset.releases.some(({ name }) => name === corePackage)) continue;
    const missing = bundledApplications.filter((name) => !changeset.releases.some((release) => release.name === name));
    if (!missing.length) continue;

    // Extend existing changesets so the generated application logs retain the
    // core summaries and their original GitHub attribution.
    const path = resolve(cwd, '.changeset', `${changeset.id}.md`);
    const source = readFileSync(path, 'utf8');
    const frontmatter = source.match(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/);
    if (!frontmatter) throw new Error(`Missing front matter in ${path}`);
    const newline = source.startsWith('---\r\n') ? '\r\n' : '\n';
    const additions = missing.map((name) => `'${name}': patch`).join(newline);
    const closing = frontmatter[0].length - 3;
    writeFileSync(path, `${source.slice(0, closing)}${additions}${newline}${source.slice(closing)}`);
  }
}

export async function versionPackages(cwd = process.cwd()) {
  await prepareCoreReleases(cwd);
  execFileSync(process.execPath, [require.resolve('@changesets/cli/bin.js'), 'version'], { cwd, stdio: 'inherit' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await versionPackages();

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import postcss from 'postcss';

// Constructed Shadow DOM stylesheets do not load @import. Resolve the public
// CSS entrypoint's local import chain at build time, from each owning package.
function readStylesheet(url, ancestors = []) {
  const filename = fileURLToPath(url);
  if (ancestors.includes(filename)) throw new Error(`Circular stylesheet import: ${filename}`);
  const stylesheet = postcss.parse(readFileSync(url, 'utf8'), { from: filename });
  stylesheet.walkAtRules('import', (rule) => {
    const imported = /^(?:url\(\s*)?(['"])(.+?)\1\s*\)?$/.exec(rule.params)?.[2];
    if (!imported) throw rule.error('Shadow styles require an unconditional quoted local CSS import.');
    const target =
      imported.startsWith('.') || imported.startsWith('/')
        ? new URL(imported, url)
        : pathToFileURL(createRequire(url).resolve(imported));
    rule.replaceWith(readStylesheet(target, [...ancestors, filename]).nodes);
  });
  return stylesheet;
}

const cherry = readStylesheet(new URL(import.meta.resolve('cherry-markdown/dist/cherry-markdown.css')));
const iconFamily = 'cherry-milkdown-icons';
cherry.walkRules((rule) => {
  if (rule.selectors.includes(':root')) {
    rule.selectors = rule.selectors.map((selector) => (selector === ':root' ? ':where(.cherry-milkdown)' : selector));
  }
});
cherry.walkDecls('font-family', (declaration) => {
  if (!/^["']?ch-icon["']?$/.test(declaration.value)) return;
  if (declaration.parent.type === 'atrule' && declaration.parent.name === 'font-face') {
    declaration.parent.remove();
  } else {
    declaration.value = iconFamily;
  }
});

const prosemirror = readStylesheet(new URL(import.meta.resolve('@milkdown/kit/prose/view/style/prosemirror.css')));
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const icons = readFileSync(new URL(import.meta.resolve('cherry-markdown/dist/fonts/ch-icon.woff2'))).toString('base64');
const output = new URL('../src/generated/cherry-styles.js', import.meta.url);
writeFileSync(
  output,
  [
    `export const styles = ${JSON.stringify([cherry.toString(), prosemirror.toString(), styles].join('\n'))};`,
    `export const iconFamily = ${JSON.stringify(iconFamily)};`,
    `export const icons = ${JSON.stringify(icons)};`,
    '',
  ].join('\n'),
);
if (process.argv.includes('--dist')) {
  mkdirSync(new URL('../dist/generated/', import.meta.url), { recursive: true });
  copyFileSync(output, new URL('../dist/generated/cherry-styles.js', import.meta.url));
}

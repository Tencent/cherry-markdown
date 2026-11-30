import { readFileSync, readdirSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vite-plus/test';

// Architectural guard, not a security sandbox: detect accidental direct DOM API use.
const rootApis = new Set([
  'getRootNode',
  'getSelection',
  'getComposedRanges',
  'activeElement',
  'elementFromPoint',
  'elementsFromPoint',
  'caretRangeFromPoint',
  'caretPositionFromPoint',
]);
const overlayApis = new Set(['showPopover', 'hidePopover', 'togglePopover']);
const shadowApis = new Set(['attachShadow', 'adoptedStyleSheets']);

function violations(file: string, source: string): string[] {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found: string[] = [];
  function visit(node: ts.Node) {
    let name: string | undefined;
    if (ts.isPropertyAccessExpression(node)) name = node.name.text;
    else if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression))
      name = node.argumentExpression.text;
    else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const property = node.propertyName ?? node.name;
      if (ts.isIdentifier(property) || ts.isStringLiteralLike(property)) name = property.text;
    }
    let owner: string | undefined;
    if (name && rootApis.has(name)) owner = 'src/wysiwyg/editor-dom.ts';
    else if (name && shadowApis.has(name)) owner = 'src/shadow-host.ts';
    else if (name && overlayApis.has(name)) owner = 'src/wysiwyg/contextual-ui.ts';
    if (owner && file !== owner) {
      const position = ast.getLineAndCharacterOfPosition(node.getStart(ast));
      found.push(`${file}:${position.line + 1}:${position.character + 1}: ${name} belongs in ${owner}`);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return found;
}

it('rejects direct, optional, bracket and destructured root-sensitive API access', () => {
  const code = `document.getSelection(); window?.getSelection?.(); root['activeElement']; const {getSelection: read, activeElement} = document;`;
  expect(violations('src/feature.ts', code)).toHaveLength(5);
  expect(violations('src/feature.ts', 'host.attachShadow({mode: "open"}); root.adoptedStyleSheets = [];')).toHaveLength(
    2,
  );
});

it('allows the owning modules and ordinary DOM or ProseMirror operations', () => {
  expect(violations('src/feature.ts', 'node.togglePopover(true);')).toHaveLength(1);
  expect(violations('src/wysiwyg/contextual-ui.ts', 'node.togglePopover(true);')).toEqual([]);
  expect(violations('src/wysiwyg/editor-dom.ts', 'document.getSelection(); surface.getRootNode();')).toEqual([]);
  expect(violations('src/shadow-host.ts', 'host.attachShadow({mode: "open"}); root.adoptedStyleSheets = [];')).toEqual(
    [],
  );
  expect(
    violations(
      'src/feature.ts',
      'view.focus(); input.focus(); view.state.selection; event.composedPath(); const text = "document.getSelection()"; // document.activeElement',
    ),
  ).toEqual([]);
});

it('keeps every handwritten runtime module behind the DOM ownership boundary', () => {
  const packageRoot = resolve(import.meta.dirname, '..');
  const files = (directory: string): string[] =>
    readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) return entry.name === 'generated' ? [] : files(path);
      return entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts') ? [path] : [];
    });
  const found = files(resolve(packageRoot, 'src')).flatMap((path) =>
    violations(relative(packageRoot, path).split('\\').join('/'), readFileSync(path, 'utf8')),
  );
  expect(found, 'Use editor-dom.ts for root-sensitive operations; shadow-host.ts owns attachment and styles.').toEqual(
    [],
  );
});

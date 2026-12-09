import { editorViewCtx, parserCtx, serializerCtx } from '@milkdown/kit/core';
import { DOMParser, DOMSerializer } from '@milkdown/kit/prose/model';
import { TextSelection } from '@milkdown/kit/prose/state';
import { redo, undo } from '@milkdown/kit/prose/history';
import { afterEach, expect, it } from 'vite-plus/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createTestEditor, editorShadow } from './helpers/create-editor';

const instances: Awaited<ReturnType<typeof createTestEditor>>[] = [];

// Full-manual parsing plus delete/undo/redo exceeds the unit default on CI runners.
it.each(['reference', 'definition'])('preserves the full manual when deleting a later footnote %s', { timeout: 15_000 }, async (kind) => {
  const manual = readFileSync(
    resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'),
    'utf8',
  ).trimEnd();
  const value = `${manual}\n\nReviewBoundaryStart\n\nAudit reference[^audit]\n\n[^audit]: Audit definition\n\nReviewBoundaryEnd`;
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  let from = -1;
  let to = -1;
  view.state.doc.forEach((node, position) => {
    if (
      kind === 'reference'
        ? node.textContent === 'Audit reference'
        : node.type.name === 'footnote_definition' && node.attrs.label === 'audit'
    ) {
      from = position;
      to = position + node.nodeSize;
    }
  });
  expect(from).toBeGreaterThan(0);
  view.dispatch(view.state.tr.delete(from, to));
  expect(instance.getMarkdown().startsWith(`${manual}\n\n`)).toBe(true);
  if (kind === 'reference') {
    expect(instance.getMarkdown()).not.toContain('Audit reference');
    expect(instance.getMarkdown()).toContain('[^audit]: Audit definition');
  } else {
    expect(instance.getMarkdown()).toContain('Audit reference');
    expect(instance.getMarkdown()).not.toContain('[^audit]:');
  }
  const deleted = instance.getMarkdown();
  expect(undo(view.state, view.dispatch)).toBe(true);
  expect(instance.getMarkdown().startsWith(`${manual}\n\n`)).toBe(true);
  expect(instance.getMarkdown()).toContain('Audit reference[^audit]');
  expect(instance.getMarkdown()).toContain('[^audit]: Audit definition');
  if (kind === 'reference') expect(instance.getMarkdown().trimEnd()).toBe(value);
  expect(redo(view.state, view.dispatch)).toBe(true);
  expect(instance.getMarkdown().trimEnd()).toBe(deleted.trimEnd());
});
afterEach(async () => {
  for (const instance of instances.splice(0)) await instance.destroy();
  document.body.replaceChildren();
});

it('uses the Markdown tokenizer for escaped, undefined and fragment footnote references', async () => {
  const value =
    '```text\n[^literal]\n```\n\n\\[\\^one] Valid[^one]\n\n[^missing]\n\n::: primary Panel\nPanel[^two] \\[\\^one]\n:::\n\n[^one]: One\n\n[^two]: Two';
  const instance = await createTestEditor({
    el: document.body.appendChild(document.createElement('div')),
    value,
  });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const references: unknown[] = [];
  view.state.doc.descendants((node) => {
    if (node.type.name === 'cherry_footnote_reference') references.push(node.attrs);
  });
  expect(references).toEqual([
    { label: 'one', number: 1 },
    { label: 'two', number: 2 },
  ]);
  expect(view.state.doc.textContent).toContain('[^one] Valid');
  expect(view.state.doc.textContent).toContain('[^missing]');
  expect(instance.getMarkdown()).toBe(value);
});

it('shares numbers with native columns and refreshes unchanged views after a reference is deleted', async () => {
  const value =
    'First[^one]\n\n::: cols\nColumn[^two]\n:::\n\nLast[^three]\n\n[^one]: First definition\n\n[^two]: Column definition\n\n[^three]: Last definition\n\n[^unused]: Unused';
  const instance = await createTestEditor({
    el: document.body.appendChild(document.createElement('div')),
    value,
  });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const shadow = editorShadow();
  const column = () => shadow.querySelector<HTMLAnchorElement>('a.footnote[data-key="two"]')!;
  const third = () => shadow.querySelector<HTMLAnchorElement>('a.footnote[data-key="three"]')!;
  const backlink = () => shadow.querySelector<HTMLAnchorElement>('[data-label="two"] a.footnote-ref')!;
  expect(column().getAttribute('href')).toBe('#fn:2');
  expect(backlink().id).toBe('fn:2');
  expect(third().getAttribute('href')).toBe('#fn:3');
  expect(shadow.querySelector('[data-label="unused"]')?.classList.contains('cherry-footnote-definition--unused')).toBe(
    true,
  );
  expect(shadow.querySelector('[data-label="unused"] a.footnote-ref')?.hasAttribute('id')).toBe(false);
  let position = -1;
  view.state.doc.descendants((node, from) => {
    if (node.type.name === 'cherry_footnote_reference' && node.attrs.label === 'one') position = from;
  });
  view.dispatch(view.state.tr.delete(position, position + 1));
  expect(column().getAttribute('href')).toBe('#fn:1');
  expect(backlink().id).toBe('fn:1');
  expect(third().getAttribute('href')).toBe('#fn:2');
  expect(instance.getMarkdown()).toBe(value.replace('First[^one]', 'First'));
});

it('keeps the full manual native-column references and later pasted reference in one numbering context', async () => {
  const manual = readFileSync(resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'), 'utf8');
  const value = manual.replace('\n## 注释/说明', '\nAcceptance[^new]\n\n[^new]: New definition\n\n## 注释/说明');
  const instance = await createTestEditor({
    el: document.body.appendChild(document.createElement('div')),
    value,
  });
  instances.push(instance);
  const shadow = editorShadow();
  const references = [...shadow.querySelectorAll<HTMLAnchorElement>('a.footnote[data-key="苏轼年龄"]')];
  expect(references).toHaveLength(3);
  references.forEach((reference) => expect(reference.getAttribute('href')).toBe('#fn:2'));
  expect(shadow.querySelector('a.footnote[data-key="new"]')?.getAttribute('href')).toBe('#fn:6');
  expect(shadow.querySelector('[data-label="new"] a.footnote-ref')?.id).toBe('fn:6');
  expect(
    [
      ...shadow.querySelectorAll<HTMLElement>('.cherry-footnote-definition:not(.cherry-footnote-definition--unused)'),
    ].map((definition) => definition.dataset.label),
  ).toEqual(['专有语法提醒', '苏轼年龄', '不通用提醒', '脚注别名1', 'another', 'new']);
  expect(instance.getMarkdown()).toBe(value);
});

it('removes a deleted definition from typed and native references and restores both on undo', async () => {
  const value = 'Text[^note]\n\n::: cols\nColumn[^note]\n:::\n\n[^note]: Definition';
  const instance = await createTestEditor({
    el: document.body.appendChild(document.createElement('div')),
    value,
  });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const shadow = editorShadow();
  expect(shadow.querySelectorAll('a.footnote[data-key="note"]')).toHaveLength(2);
  let from = -1,
    size = 0;
  view.state.doc.forEach((node, position) => {
    if (node.type.name === 'footnote_definition') {
      from = position;
      size = node.nodeSize;
    }
  });
  view.dispatch(view.state.tr.delete(from, from + size));
  expect(shadow.querySelectorAll('a.footnote[data-key="note"]')).toHaveLength(0);
  expect(view.state.doc.firstChild?.textContent).toBe('Text[^note]');
  expect(undo(view.state, view.dispatch)).toBe(true);
  expect(shadow.querySelectorAll('a.footnote[data-key="note"]')).toHaveLength(2);
  expect(instance.getMarkdown()).toBe(value);
});

it.each([1, 2])(
  'keeps %i pasted definitions in the document footer with selection and history intact',
  async (count) => {
    const value = '# Before\n\nPaste marker\n\nAfter[^old]\n\n[^old]: Existing definition';
    const instance = await createTestEditor({
      el: document.body.appendChild(document.createElement('div')),
      value,
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    const before = view.state.doc;
    const definitions = Array.from({ length: count }, (_, index) => `[^new${index}]: New definition ${index}`);
    const payload = `New${definitions.map((_, index) => `[^new${index}]`).join('')}\n\n${definitions.join('\n\n')}`;
    const parsed = instance.editor.action((ctx) => ctx.get(parserCtx)(payload))!;
    const dom = DOMSerializer.fromSchema(view.state.schema).serializeFragment(parsed.content);
    const slice = DOMParser.fromSchema(view.state.schema).parseSlice(dom);
    let position = -1;
    before.descendants((node, from) => {
      if (node.isText && node.text === 'Paste marker') position = from;
    });
    expect(position).toBeGreaterThan(0);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(before, position, position + 'Paste marker'.length)));
    view.dispatch(view.state.tr.replaceSelection(slice));

    const order: string[] = [];
    view.state.doc.forEach((node) => {
      order.push(node.type.name === 'footnote_definition' ? `definition:${node.attrs.label}` : node.textContent);
    });
    expect(order).toEqual([
      'Before',
      'New',
      'After',
      ...definitions.map((_, index) => `definition:new${index}`),
      'definition:old',
      '',
    ]);
    expect(view.state.selection.$from.parent.textContent).toBe(`New definition ${count - 1}`);
    const references: unknown[] = [];
    view.state.doc.descendants((node) => {
      if (node.type.name === 'cherry_footnote_reference') references.push(node.attrs);
    });
    expect(references).toEqual([
      ...definitions.map((_, index) => ({ label: `new${index}`, number: index + 1 })),
      { label: 'old', number: count + 1 },
    ]);
    const after = view.state.doc;
    expect(undo(view.state, view.dispatch)).toBe(true);
    expect(view.state.doc.eq(before)).toBe(true);
    expect(instance.getMarkdown()).toBe(value);
    expect(redo(view.state, view.dispatch)).toBe(true);
    expect(view.state.doc.eq(after)).toBe(true);
    const serialized = instance.editor.action((ctx) => ctx.get(serializerCtx)(view.state.doc));
    expect(serialized.indexOf('After')).toBeLessThan(serialized.indexOf('[^new0]:'));
  },
);

it('preserves every untouched manual byte when native paste adds a reference and footer definition', async () => {
  const manual = readFileSync(resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'), 'utf8');
  const value = manual.replace('\n## 注释/说明', '\n# Paste acceptance\n\nPaste marker\n\n## 注释/说明');
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const payload = 'Acceptance[^new]\n\n[^new]: New definition';
  const parsed = instance.editor.action((ctx) => ctx.get(parserCtx)(payload))!;
  const dom = DOMSerializer.fromSchema(view.state.schema).serializeFragment(parsed.content);
  const slice = DOMParser.fromSchema(view.state.schema).parseSlice(dom);
  let position = -1;
  view.state.doc.descendants((node, from) => {
    if (node.isText && node.text === 'Paste marker') position = from;
  });
  view.dispatch(
    view.state.tr
      .setSelection(TextSelection.create(view.state.doc, position, position + 'Paste marker'.length))
      .replaceSelection(slice),
  );
  expect(instance.getMarkdown()).toBe(`${value.replace('Paste marker', 'Acceptance[^new]')}\n[^new]: New definition\n`);
});

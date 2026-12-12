import { parseTableChart } from '../src/wysiwyg/table-chart';
import { tableChartRevision } from '../src/wysiwyg/table-chart-plugin';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { editorViewCtx, parserCtx } from '@milkdown/kit/core';
import { TextSelection } from '@milkdown/kit/prose/state';
import { CellSelection } from '@milkdown/kit/prose/tables';
import { afterEach, expect, it } from 'vite-plus/test';
import { createTestEditor } from './helpers/create-editor';

const instances: Awaited<ReturnType<typeof createTestEditor>>[] = [];
afterEach(async () => {
  for (const instance of instances.splice(0)) await instance.destroy();
  document.body.replaceChildren();
});

async function type(source: string, code = false) {
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({ el, value: code ? '`literal `' : '' });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const end = 1 + view.state.doc.firstChild!.content.size;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)));
  for (const character of source) {
    const { from, to } = view.state.selection;
    const handled = view.someProp('handleTextInput', (handler) =>
      handler(view, from, to, character, () => view.state.tr.insertText(character)),
    );
    if (!handled) view.dispatch(view.state.tr.insertText(character));
    // Allow queued source updates between native-style keystrokes.
    await Promise.resolve();
  }
  return { instance, doc: view.state.doc };
}

for (const space of [' ', '\u00a0', '\t']) {
  it(`links a typed URL with a ${JSON.stringify(space)} boundary without consuming punctuation`, async () => {
    const { doc } = await type(`https://example.com/path?a=1&b=2,${space}`);
    expect(doc.textContent).toBe(`https://example.com/path?a=1&b=2,${space}`);
    expect(doc.firstChild!.firstChild!.marks[0].attrs.href).toBe('https://example.com/path?a=1&b=2');
    expect(doc.firstChild!.lastChild!.marks).toEqual([]);
  });
}

it('creates an emoji atom from the same typed syntax used on import', async () => {
  const { instance, doc } = await type(':smile:');
  expect(doc.firstChild!.firstChild!.type.name).toBe('cherry_emoji');
  expect(doc.firstChild!.firstChild!.attrs.source).toBe(':smile:');
  expect(instance.getMarkdown().trimEnd()).toBe(':smile:');
});

it('keeps typed URLs and emoji literal inside inline code', async () => {
  const source = 'https://example.com/path :smile:';
  const { doc } = await type(source, true);
  expect(doc.textContent).toBe(`literal ${source}`);
  expect(doc.firstChild!.childCount).toBe(1);
  expect(doc.firstChild!.firstChild!.marks.map((mark) => mark.type.name)).toEqual(['inlineCode']);
});

it('preserves unrelated source formatting while typing and converting an escaped URL', async () => {
  const prefix = '* Untouched list marker\n\nlabel:$$\nx+1\n$$\n\n';
  const value = `${prefix}https\\://example\n\nAfter URL`;
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({ el, value });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  let position = -1;
  view.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === 'https://example') position = pos;
  });
  expect(position).toBeGreaterThan(0);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, position + 'https://example'.length)));
  let typed = 'https://example';
  for (const character of ['.', 'com/acceptance?a=1&b=2', '\u00a0']) {
    typed += character;
    const { from, to } = view.state.selection;
    const handled = view.someProp('handleTextInput', (handler) =>
      handler(view, from, to, character, () => view.state.tr.insertText(character)),
    );
    if (!handled) view.dispatch(view.state.tr.insertText(character));
    expect(instance.getMarkdown().startsWith(prefix), typed).toBe(true);
  }
});

it('honors escaped autolinks while retaining bare URLs and email links', async () => {
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({
    el,
    value:
      'https\\://example.com www\\.example.com user\\@example.com\n\nhttps://example.com user@example.com www.example.com',
  });
  instances.push(instance);
  const doc = instance.editor.action((ctx) => ctx.get(editorViewCtx).state.doc);
  doc.firstChild!.forEach((node) => expect(node.marks).toEqual([]));
  let links = 0;
  doc.child(1).forEach((node) => {
    if (node.marks.some((mark) => mark.type.name === 'link')) links += 1;
  });
  expect(links).toBe(3);
});

it('resolves titled references throughout the full manual after native block segmentation', async () => {
  const manual = readFileSync(resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'), 'utf8');
  const source =
    '[acceptance-ref]: https://example.com/reference "Reference title"\n\n[[toc]]\n\n[Reference label][acceptance-ref]\n\n```text\n[acceptance-ref]: https://example.com/code-only\n```';
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({
    el,
    value: manual.replace('\n## 注释/说明', () => `\n# Reference验收\n\n${source}\n## 注释/说明`),
  });
  instances.push(instance);
  const doc = instance.editor.action((ctx) => ctx.get(editorViewCtx).state.doc);
  let found = false;
  doc.descendants((node) => {
    if (node.isText && node.text === 'Reference label') {
      found = true;
      expect(node.marks.find((mark) => mark.type.name === 'link')?.attrs).toEqual({
        href: 'https://example.com/reference',
        title: 'Reference title',
        reference: 'acceptance-ref',
      });
    }
  });
  expect(found).toBe(true);
});

it('parses a labelled formula followed by ordinary content', async () => {
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({ el, value: 'start' });
  instances.push(instance);
  const doc = instance.editor.action((ctx) => ctx.get(parserCtx)('label:$$\nx+1\n$$\n\nafter'));
  expect(doc?.child(0).type.name).toBe('cherry_labelled_math');
  expect(doc?.child(1).textContent).toBe('after');
});

it.each([
  ['```text\nlabel:$$\nx+1\n$$\n```', 'code_block'],
  ['    label:$$\n    x+1\n    $$', 'code_block'],
  ['label:$$\nx+1', 'paragraph'],
])('keeps literal or unfinished labelled formula syntax in its original context: %s', async (value, type) => {
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({ el, value });
  instances.push(instance);
  const doc = instance.editor.action((ctx) => ctx.get(editorViewCtx).state.doc);
  expect(doc.firstChild!.type.name).toBe(type);
  expect(doc.firstChild!.textContent).toContain('label:$$');
  expect(instance.getMarkdown()).toBe(value);
});

it.each([
  ['label:$$\n[[toc]]\n$$\n\nafter', '[[toc]]', false],
  ['> label:$$\n> x+1\n> $$\n\nAfter quote', 'x+1', true],
  ['label:$$\nx+1\n  $$\n\nafter', 'x+1', false],
])('keeps labelled math content inside its own lexical boundary: %s', async (value, expression, quoted) => {
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({ el, value });
  instances.push(instance);
  const doc = instance.editor.action((ctx) => ctx.get(editorViewCtx).state.doc);
  const wrapper = quoted ? doc.firstChild!.firstChild! : doc.firstChild!;
  expect(wrapper.type.name).toBe('cherry_labelled_math');
  expect(wrapper.child(1).attrs.value).toBe(expression);
  expect(doc.lastChild!.textContent).toMatch(/after|After quote/);
  expect(instance.getMarkdown()).toBe(value);
});

async function typeInTable(source: string, column = 0, row = 0, cellSelection = false, prefix = '') {
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({
    el,
    value: `${prefix}| First | Second |\n| --- | --- |\n| Third | Fourth |`,
  });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const parsedSourceSizes: number[] = [];
  if (prefix) {
    instance.editor.action((ctx) => {
      const parse = ctx.get(parserCtx);
      ctx.set(parserCtx, (value) => {
        parsedSourceSizes.push(value.length);
        return parse(value);
      });
    });
  }
  const cells: number[] = [];
  view.state.doc.descendants((node, position) => {
    if (node.type.name === 'table_header' || node.type.name === 'table_cell') cells.push(position);
  });
  const position = cells[cells.length - 4 + row * 2 + column];
  const original = view.state.doc.nodeAt(position)!;
  view.dispatch(
    view.state.tr.setSelection(
      cellSelection
        ? CellSelection.create(view.state.doc, position)
        : TextSelection.create(view.state.doc, position + 2, position + original.nodeSize - 2),
    ),
  );
  for (const character of source) {
    const { from, to } = view.state.selection;
    const handled = view.someProp('handleTextInput', (handler) =>
      handler(view, from, to, character, () => view.state.tr.insertText(character)),
    );
    if (!handled) view.dispatch(view.state.tr.insertText(character));
    // Flush every intermediate control draft, not only the completed JSON.
    await Promise.resolve();
  }
  return { instance, cell: view.state.doc.nodeAt(position)!, parsedSourceSizes };
}

it.each([
  '**Budget** :smile: $x$ !!red Raw!!',
  'Budget | $1 ~D ~T',
  'Path \\a\\b "quoted" & <raw>',
  'Entities &amp; &#124; &quot;',
  'Chrome\u00a0space',
])('keeps chart descriptor JSON literal through input and reload: %s', async (title) => {
  const options = { title, url: 'https://example.com ', 'key|&amp;': { 'nested|': 'Value | &amp;' } };
  const source = `:line:${JSON.stringify(options)}`;
  const { instance, cell } = await typeInTable(source);
  expect(cell.textContent).toBe(source);
  expect(cell.firstChild!.childCount).toBe(1);
  expect(cell.firstChild!.firstChild!.isText).toBe(true);
  expect(cell.firstChild!.firstChild!.marks).toEqual([]);
  const saved = instance.getMarkdown();
  expect(parseTableChart(saved)?.options).toEqual(options);
  instance.setMarkdown(saved);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  expect(view.state.doc.firstChild!.firstChild!.firstChild!.textContent).toBe(source);
  expect(instance.getMarkdown()).toBe(saved);
});

it.each([
  [1, 0],
  [0, 1],
])('retains ordinary emoji input in table column %s row %s', async (column, row) => {
  const { cell } = await typeInTable(':smile:', column, row);
  expect(cell.firstChild!.firstChild!.type.name).toBe('cherry_emoji');
});

it('retains formatting in ordinary first-column headers', async () => {
  const { cell } = await typeInTable('**Budget**');
  expect(cell.textContent).toBe('Budget');
  expect(cell.firstChild!.firstChild!.marks.map((mark) => mark.type.name)).toEqual(['strong']);
});

it('replaces a selected header cell with a complete literal chart descriptor', async () => {
  const source = ':line:{"title":"Selected cell"}';
  const { cell } = await typeInTable(source, 0, 0, true);
  expect(cell.textContent).toBe(source);
  expect(cell.firstChild!.firstChild!.isText).toBe(true);
});

it('retains a literal chart header when recursive document fragments are merged', async () => {
  const el = document.body.appendChild(document.createElement('div'));
  const control = ':line:{"title":"Merged fragments"}';
  const value = `:::info Before\nPanel\n:::\n\n| ${control} | Value |\n| --- | --- |\n| Sales | 20 |`;
  const instance = await createTestEditor({ el, value });
  instances.push(instance);
  const headers = () => {
    const cells: string[] = [];
    instance.editor.action((ctx) =>
      ctx.get(editorViewCtx).state.doc.descendants((node) => {
        if (node.type.name === 'table_header') {
          expect(node.firstChild!.firstChild!.isText).toBe(true);
          cells.push(node.textContent);
        }
      }),
    );
    return cells;
  };
  expect(headers()).toEqual([control, 'Value']);
  instance.setMarkdown(instance.getMarkdown());
  expect(headers()).toEqual([control, 'Value']);
});

it('preserves the complete manual source when typing entity-like chart parameters', async () => {
  const manual = readFileSync(resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'), 'utf8');
  const source = ':line:{"title":"Entities &amp; &#124; &quot;"}';
  const { instance, parsedSourceSizes } = await typeInTable(source, 0, 0, true, `${manual}\n\n`);
  const saved = instance.getMarkdown();
  expect(saved.startsWith(manual)).toBe(true);
  expect(parsedSourceSizes.filter((size) => size > 1024).length).toBeLessThan(3);
  instance.setMarkdown(saved);
  expect(instance.getMarkdown()).toBe(saved);
}, 30000);

it('keeps globally defined footnote syntax literal in an ordinary table cell through reload', async () => {
  const { instance } = await typeInTable('[^note]', 1, 0, true, '[^note]: Definition\n\n');
  const readCell = () =>
    instance.editor.action((ctx) => ctx.get(editorViewCtx).state.doc.firstChild!.firstChild!.child(1));
  expect(readCell().textContent).toBe('[^note]');
  expect(readCell().firstChild!.firstChild!.isText).toBe(true);
  const saved = instance.getMarkdown();
  instance.setMarkdown(saved);
  expect(readCell().textContent).toBe('[^note]');
  expect(readCell().firstChild!.firstChild!.isText).toBe(true);
});

it('keeps composition commits literal in a chart control field', async () => {
  const { instance } = await typeInTable(':line:{"title":"');
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  view.dispatch(view.state.tr.insertText('**预算**'));
  view.dom.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '**预算**' }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  const paragraph = view.state.doc.firstChild!.firstChild!.firstChild!.firstChild!;
  expect(paragraph.textContent).toBe(':line:{"title":"**预算**');
  expect(paragraph.childCount).toBe(1);
  expect(paragraph.firstChild!.marks).toEqual([]);
});

it('preserves outside control whitespace while rendering the trimmed chart descriptor', async () => {
  const { instance, cell } = await typeInTable(':line: ');
  expect(cell.textContent).toBe(':line: ');
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const revision = tableChartRevision(view.state.doc.firstChild!, 0)!;
  expect(parseTableChart(revision.source)?.type).toBe('line');
  const saved = instance.getMarkdown();
  instance.setMarkdown(saved);
  expect(view.state.doc.firstChild!.firstChild!.firstChild!.textContent).toBe(':line: ');
});

it('retains ordinary Markdown formatting after a composition commit', async () => {
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({ el, value: '' });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  view.dispatch(view.state.tr.insertText('**预算**'));
  view.dom.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '**预算**' }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(view.state.doc.firstChild!.textContent).toBe('预算');
  expect(view.state.doc.firstChild!.firstChild!.marks.map((mark) => mark.type.name)).toEqual(['strong']);
});

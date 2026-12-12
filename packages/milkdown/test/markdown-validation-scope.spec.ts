import { editorViewCtx, parserCtx, remarkCtx, serializerCtx } from '@milkdown/kit/core';
import { CellSelection } from '@milkdown/kit/prose/tables';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { withEditableTail } from '../src/document-update';
import { createMarkdownValidationScope } from '../src/markdown-validation-scope';
import type { MarkdownNode } from '../src/wysiwyg/transform';
import { createTestEditor, editorShadow } from './helpers/create-editor';

const instances: Awaited<ReturnType<typeof createTestEditor>>[] = [];
afterEach(async () => {
  for (const instance of instances.splice(0)) await instance.destroy();
  document.body.replaceChildren();
});

it.each([
  { source: 'Target', replacement: 'Updated' },
  { source: '# Target', replacement: 'Updated' },
  { source: '```text\nTarget\n```', replacement: '[^note]' },
  { source: '+++ Expansion\nTarget\n+++', replacement: 'Updated' },
])('uses the same isolated-block proof for $source', async ({ source, replacement }) => {
  const raw = `[^note]: Definition\n\nBefore\n\n${source}\n\nAfter`;
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value: raw });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const before = view.state.doc;
  let position = -1;
  before.descendants((node, from) => {
    if (node.isText && node.text === 'Target') position = from;
  });
  const next = view.state.tr.insertText(replacement, position, position + 'Target'.length).doc;
  instance.editor.action((ctx) => {
    const remark = ctx.get(remarkCtx);
    const scope = createMarkdownValidationScope().prepare(
      raw,
      before,
      next,
      () => remark.runSync(remark.parse(raw), raw) as MarkdownNode,
      ctx.get(parserCtx),
    );
    expect(scope?.matches(raw.replace('Target', replacement))).toBe(true);
  });
});

it('validates an isolated full-manual Detail disclosure without reparsing unrelated roots', async () => {
  const manual = readFileSync(resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'), 'utf8');
  const marker = '\n## 注释/说明';
  const raw = manual.replace(marker, `\n\n+++ Acceptance expansion\nAcceptance isolated body\n+++\n${marker}`);
  const el = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({ el, value: raw });
  instances.push(instance);
  const parse = instance.editor.action((ctx) => {
    const tracked = vi.fn(ctx.get(parserCtx));
    ctx.set(parserCtx, tracked);
    return tracked;
  });
  const detail = [...editorShadow(el).querySelectorAll<HTMLElement>('[data-cherry-compound="cherry_detail"]')].find(
    (element) => element.textContent?.includes('Acceptance isolated body'),
  )!;
  detail.querySelector<HTMLButtonElement>('[title="切换默认展开状态"]')!.click();
  const saved = instance.getMarkdown();
  expect(saved).toContain('++- Acceptance expansion');
  expect(parse.mock.calls.length).toBeGreaterThan(0);
  expect(parse.mock.calls.every(([source]) => source.length < 1000)).toBe(true);
  expect(saved.startsWith(manual.slice(0, manual.indexOf(marker)))).toBe(true);
  expect(saved.endsWith(manual.slice(manual.indexOf(marker)))).toBe(true);
  instance.setMarkdown(saved);
  expect(instance.getMarkdown()).toBe(saved);
});

it.each(['# Last heading\n', 'Last paragraph\n', '```text\nLiteral\n```\n'])(
  'proves an editor-only footer paragraph against its preceding source block: %s',
  async (ending) => {
    const raw = `[^note]: Definition\n\nReference[^note]\n\n${ending}`;
    const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value: raw });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    const before = view.state.doc;
    expect(before.lastChild?.textContent).toBe('');
    const next = view.state.applyTransaction(view.state.tr.insertText('Appended', before.content.size - 1)).state.doc;
    instance.editor.action((ctx) => {
      const parse = ctx.get(parserCtx);
      const remark = ctx.get(remarkCtx);
      const scope = createMarkdownValidationScope().prepare(
        raw, before, next, () => remark.runSync(remark.parse(raw), raw) as MarkdownNode, parse,
      );
      const candidate = `${raw}\nAppended`;
      expect(scope?.matches(candidate)).toBe(true);
      expect(withEditableTail(parse(candidate)!).eq(next)).toBe(true);
    });
  },
);

it('rejects a synthetic footer when an unfinished fence would absorb its input', async () => {
  const raw = '[^note]: Definition\n\nReference[^note]\n\n```text\nLiteral';
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value: raw });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const before = view.state.doc;
  const next = view.state.applyTransaction(view.state.tr.insertText('Appended', before.content.size - 1)).state.doc;
  instance.editor.action((ctx) => {
    const remark = ctx.get(remarkCtx);
    expect(createMarkdownValidationScope().prepare(
      raw, before, next, () => remark.runSync(remark.parse(raw), raw) as MarkdownNode, ctx.get(parserCtx),
    )).toBeUndefined();
  });
});

it('rejects an unterminated fence even when its isolated code value would match', async () => {
  const raw = 'Before\n\n~~~text\nTarget\n~~~\n\nAfter';
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value: raw });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const before = view.state.doc;
  let position = -1;
  before.descendants((node, from) => {
    if (node.isText && node.text === 'Target') position = from;
  });
  const next = view.state.tr.insertText('Target\n```', position, position + 'Target'.length).doc;
  instance.editor.action((ctx) => {
    const parse = ctx.get(parserCtx);
    const serialize = ctx.get(serializerCtx);
    const remark = ctx.get(remarkCtx);
    const scope = createMarkdownValidationScope().prepare(
      raw,
      before,
      next,
      () => remark.runSync(remark.parse(raw), raw) as MarkdownNode,
      parse,
    )!;
    expect(scope.matches(raw.replace('Target\n~~~', 'Target\n```'))).toBeUndefined();
    const saved = scope.reconcile(serialize(before), serialize(next), serialize)!;
    expect(saved.startsWith('Before\n\n')).toBe(true);
    expect(saved.endsWith('\n\nAfter')).toBe(true);
    expect(parse(saved)?.eq(next)).toBe(true);
  });
});

it('keeps full validation for a Detail whose links depend on an outside definition', async () => {
  const raw = '[shared]: https://example.com\n\nBefore\n\n+++ Expansion\n[linked][shared]\n+++\n\nAfter';
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value: raw });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const before = view.state.doc;
  let position = -1;
  before.descendants((node, from) => {
    if (node.type.name === 'cherry_compound_item') position = from;
  });
  const item = before.nodeAt(position)!;
  const next = view.state.tr.setNodeMarkup(position, undefined, { ...item.attrs, open: true }).doc;
  instance.editor.action((ctx) => {
    const remark = ctx.get(remarkCtx);
    const scope = createMarkdownValidationScope().prepare(
      raw,
      before,
      next,
      () => remark.runSync(remark.parse(raw), raw) as MarkdownNode,
      ctx.get(parserCtx),
    );
    expect(scope).toBeUndefined();
  });
});

it('requires full model validation after an unparsed source draft and resumes when it is closed', async () => {
  const value = '<span>Owned</span>\n\nBody one\n\nBody two';
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const parse = instance.editor.action((ctx) => {
    const tracked = vi.fn(ctx.get(parserCtx));
    ctx.set(parserCtx, tracked);
    return tracked;
  });
  const source = (value: string) => {
    let position = -1;
    view.state.doc.descendants((node, from) => {
      if (node.type.name === 'cherry_html_inline') position = from;
    });
    const node = view.state.doc.nodeAt(position)!;
    view.dispatch(view.state.tr.setNodeMarkup(position, undefined, { ...node.attrs, source: value }));
    instance.getMarkdown();
  };
  const body = (before: string, after: string) => {
    let position = -1;
    view.state.doc.descendants((node, from) => {
      if (node.isText && node.text === before) position = from;
    });
    view.dispatch(view.state.tr.insertText(after, position, position + before.length));
    instance.getMarkdown();
  };
  source('<span>Owned');
  parse.mockClear();
  body('Body one', 'Updated one');
  expect(parse.mock.calls.some(([markdown]) => markdown.includes('<span>'))).toBe(true);
  source('<span>Owned</span>');
  parse.mockClear();
  body('Body two', 'Updated two');
  expect(parse.mock.calls.some(([markdown]) => markdown.includes('<span>'))).toBe(false);
  expect(instance.getMarkdown()).toBe(value.replace('Body one', 'Updated one').replace('Body two', 'Updated two'));
});

it('binds the complete manual table once and validates only the changed table', async () => {
  const manual = readFileSync(resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'), 'utf8');
  const raw = `${manual}\n\n| First | Second |\n| --- | --- |\n| Third | Fourth |`;
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value: raw });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const before = view.state.doc;
  let tableIndex = -1;
  let position = -1;
  before.forEach((node, from, index) => {
    if (node.type.name === 'table') {
      tableIndex = index;
      position = from + 2;
    }
  });
  view.dispatch(view.state.tr.setSelection(CellSelection.create(before, position)));
  const { from, to } = view.state.selection;
  view.someProp('handleTextInput', (handler) => handler(view, from, to, ':', () => view.state.tr.insertText(':')));
  const next = view.state.doc;
  const { parse, tree } = instance.editor.action((ctx) => {
    const remark = ctx.get(remarkCtx);
    return { parse: ctx.get(parserCtx), tree: remark.runSync(remark.parse(raw), raw) as MarkdownNode };
  });
  const readTree = vi.fn(() => tree);
  const scope = createMarkdownValidationScope();
  const validation = scope.prepare(raw, before, next, readTree, parse);
  expect(validation).toBeDefined();
  const candidate = raw.replace('| First | Second |', '| :     | Second |');
  expect(validation!.matches(candidate)).toBe(true);
  expect(validation!.matches(candidate.replace('## 注释/说明', '## Changed outside table'))).toBeUndefined();
  validation!.commit(candidate);
  const second = candidate.replace('| :     | Second |', '| :l    | Second |');
  const table = parse('| :l | Second |\n| --- | --- |\n| Third | Fourth |')!.firstChild!;
  const secondDoc = next.copy(next.content.replaceChild(tableIndex, table));
  const reused = scope.prepare(candidate, next, secondDoc, readTree, parse);
  expect(reused?.matches(second)).toBe(true);
  expect(readTree).toHaveBeenCalledOnce();
});

it.each([
  { title: 'unseparated boundaries', prefix: '# Heading\n', edit: 'Changed', other: false },
  { title: 'document reference context', prefix: '[^note]: Definition\n\n', edit: '[^note]', other: false },
  { title: 'multiple changed root blocks', prefix: 'Before\n\n', edit: 'Changed', other: true },
])('retains full validation for $title', async ({ prefix, edit, other }) => {
  const raw = `${prefix}| A | B |\n| --- | --- |\n| C | D |`;
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value: raw });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const before = view.state.doc;
  let position = -1;
  before.descendants((node, from) => {
    if (node.isText && node.text === 'B') position = from;
  });
  const transaction = view.state.tr.insertText(edit, position, position + 1);
  if (other) transaction.insertText('Prefix ', 1);
  instance.editor.action((ctx) => {
    const remark = ctx.get(remarkCtx);
    const readTree = () => remark.runSync(remark.parse(raw), raw) as MarkdownNode;
    expect(
      createMarkdownValidationScope().prepare(raw, before, transaction.doc, readTree, ctx.get(parserCtx)),
    ).toBeUndefined();
  });
});

it.each([' ', '\u00a0', '  ', '\t', ' \t'])(
  'keeps cell edge whitespace %j on the isolated table validation path',
  async (space) => {
    const manual = readFileSync(resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'), 'utf8');
    const raw = `${manual.trimEnd()}\n\n| A | B |\n| --- | --- |\n| 1 | Last cell |`;
    const instance = await createTestEditor({
      el: document.body.appendChild(document.createElement('div')),
      value: raw,
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    const parse = instance.editor.action((ctx) => {
      const tracked = vi.fn(ctx.get(parserCtx));
      ctx.set(parserCtx, tracked);
      return tracked;
    });
    let position = -1;
    view.state.doc.descendants((node, from) => {
      if (node.isText && node.text === 'Last cell') position = from;
    });
    view.dispatch(view.state.tr.insertText(`${space}Edited${space}`, position, position + 'Last cell'.length));
    const saved = instance.getMarkdown();
    expect(saved.startsWith(manual.trimEnd())).toBe(true);
    expect(parse.mock.calls.every(([source]) => source.length < 1000)).toBe(true);
    const edited = view.state.doc;
    instance.setMarkdown(saved);
    expect(view.state.doc.eq(edited)).toBe(true);
  },
);

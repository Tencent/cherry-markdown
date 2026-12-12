import { editorViewCtx, parserCtx } from '@milkdown/kit/core';
import { Fragment, Slice } from '@milkdown/kit/prose/model';
import { TextSelection } from '@milkdown/kit/prose/state';
import { redo, undo } from '@milkdown/kit/prose/history';
import { afterEach, expect, it } from 'vite-plus/test';
import { createTestEditor } from './helpers/create-editor';

const instances: Awaited<ReturnType<typeof createTestEditor>>[] = [];
afterEach(async () => {
  for (const instance of instances.splice(0)) await instance.destroy();
  document.body.replaceChildren();
});

function clipboard(data: Record<string, string | undefined>) {
  return { clipboardData: { getData: (type: string) => data[type] ?? '' } } as unknown as ClipboardEvent;
}

it.each([
  { atStart: true, html: false },
  { atStart: false, html: false },
  { atStart: true, html: true },
  { atStart: false, html: true },
])('keeps document metadata in its valid context: $atStart, HTML=$html', async ({ atStart, html }) => {
  const instance = await createTestEditor({
    el: document.body.appendChild(document.createElement('div')),
    value: '# Title\n\nBody',
  });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const position = atStart ? 1 : view.state.doc.content.size - 1;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, position)));
  const source = '---\ntitle: Before\n---';
  const parsed = instance.editor.action((ctx) => ctx.get(parserCtx)(source))!;
  const preprocessed = html ? new Slice(Fragment.from(parsed.firstChild!), 0, 0) : Slice.empty;
  expect(
    view.someProp('handlePaste', (handler) =>
      handler(view, clipboard({ 'text/plain': source, 'text/html': html ? '<div>metadata</div>' : '' }), preprocessed),
    ),
  ).toBe(true);
  const metadata: number[] = [];
  view.state.doc.descendants((node, from) => {
    if (node.type.name === 'cherry_frontmatter') metadata.push(from);
  });
  expect(metadata).toEqual(atStart ? [0] : []);
  if (atStart) {
    expect(view.state.doc.child(1).type.name).toBe('heading');
    expect(view.state.doc.child(1).textContent).toBe('Title');
    expect(instance.getMarkdown()).toBe(`${source}\n\n# Title\n\nBody`);
  } else {
    expect(instance.getMarkdown().startsWith('# Title\n\nBody')).toBe(true);
    expect(view.state.doc.textContent).toContain('title: Before');
  }
});

it('pastes the configured Markdown model directly, retaining mark whitespace and undo boundaries', async () => {
  const value = 'Before\n\nPlaceholder\n\nAfter';
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const from = view.state.doc.firstChild!.nodeSize + 1;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, from + 'Placeholder'.length)));
  const source = '{ 注音 | zhù yīn } and ^`code`^';
  const parsed = instance.editor.action((ctx) => ctx.get(parserCtx)(source))!;
  expect(
    view.someProp('handlePaste', (handler) => handler(view, clipboard({ 'text/plain': source }), Slice.empty)),
  ).toBe(true);
  expect(view.state.doc.child(1).toJSON()).toEqual(parsed.firstChild!.toJSON());
  expect(instance.getMarkdown().startsWith('Before\n\n')).toBe(true);
  expect(instance.getMarkdown().endsWith('\n\nAfter')).toBe(true);
  expect(undo(view.state, view.dispatch)).toBe(true);
  expect(instance.getMarkdown()).toBe(value);
  expect(redo(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.child(1).toJSON()).toEqual(parsed.firstChild!.toJSON());
});

it('inherits the active mark for an ordinary plain-text paste', async () => {
  const instance = await createTestEditor({
    el: document.body.appendChild(document.createElement('div')),
    value: '!!red Replace!!',
  });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 8)));
  expect(
    view.someProp('handlePaste', (handler) => handler(view, clipboard({ 'text/plain': 'Pasted' }), Slice.empty)),
  ).toBe(true);
  expect(view.state.doc.firstChild!.firstChild!.marks.map((mark) => mark.type.name)).toEqual(['cherry_color']);
  expect(instance.getMarkdown()).toBe('!!red Pasted!!');
});

it.each([
  { value: 'Body', data: { 'text/plain': 'Text', 'text/html': '<b>Text</b>' } },
  { value: 'Body', data: { 'text/plain': 'const x = 1', 'vscode-editor-data': '{"mode":"javascript"}' } },
  { value: '```text\nCode\n```', data: { 'text/plain': '!!red literal!!' } },
  { value: '`Code`', data: { 'text/plain': '!!red literal!!' } },
])('delegates non-Markdown clipboard ownership for $value', async ({ value, data }) => {
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
  const before = view.state.doc;
  expect(view.props.handlePaste?.(view, clipboard(data), Slice.empty)).toBe(false);
  expect(view.state.doc.eq(before)).toBe(true);
});

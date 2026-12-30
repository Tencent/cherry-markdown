// @vitest-environment jsdom
import { it, expect, vi } from 'vitest';
import { EditorView as CodeView } from '@codemirror/view';
import { EditorView as RichView } from '@milkdown/kit/prose/view';
import { Schema } from '@milkdown/kit/prose/model';
import { Editor, defaultValueCtx, editorViewCtx, remarkCtx, rootCtx } from '@milkdown/kit/core';
import { commonmark } from '@milkdown/kit/preset/commonmark';
import { $prose, getMarkdown } from '@milkdown/kit/utils';
import { EditorState } from '@milkdown/kit/prose/state';
import * as code from '@/adapters/cherry/decorations';
import * as rich from '@/adapters/milkdown/decorations';
import { reviewMarks } from '@/adapters/decorations';
import { compareDocument } from '@/services/review';

const original = '深圳天气';
const marks = reviewMarks(compareDocument(original, '深圳冬天'), {}, 0, 'diff', false);
it('maps CodeMirror marks through edits and removes only the requested channel', () => {
  const view = new CodeView({ parent: document.body, doc: original });
  try {
    code.decorate(view, marks);
    const clear = code.suggest(view, 4, '太冷了');
    expect(view.contentDOM.querySelector('.ai-ghost')?.textContent).toBe('太冷了');
    expect(view.state.doc.toString()).toBe(original);
    clear();
    expect(view.contentDOM.querySelector('.ai-ghost')).toBeNull();
    view.dispatch({ changes: { from: 0, insert: '今天' } });
    expect(view.contentDOM.querySelector('.review-delete')?.textContent).toBeTruthy();
    code.decorate(view);
    expect(view.contentDOM.querySelector('[data-review-index]')).toBeNull();
    expect(view.state.doc.toString()).toBe(`今天${original}`);
  } finally {
    view.destroy();
  }
});

it('anchors to ProseMirror text after a repeated link destination and never serializes widgets', () => {
  const schema = new Schema({
    nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*', toDOM: () => ['p', 0] }, text: {} },
  });
  const paragraph = (text: string) => schema.node('paragraph', null, schema.text(text));
  const doc = schema.node('doc', null, [paragraph('链接'), paragraph(original)]);
  const state = EditorState.create({ doc, plugins: [rich.review.plugin, rich.ghost.plugin] });
  const view = new RichView(document.body, { state });
  const prefix = '[链接](深圳天气)\n\n';
  const token = (value: string, offset: number) => ({
    type: 'text',
    value,
    position: { start: { offset }, end: { offset: offset + value.length } },
  });
  const parser = { parse: () => ({ type: 'root', children: [token('链接', 1), token(original, prefix.length)] }) };
  try {
    const next = reviewMarks(compareDocument(prefix + original, `${prefix}深圳冬天`), {}, 0, 'diff', false);
    rich.decorate(view, parser, next);
    const clear = rich.suggest(view, doc.content.size - 1, '太冷了');
    expect(view.dom.querySelector('p:last-child .review-insert')).toBeTruthy();
    expect(view.dom.querySelector('.ai-ghost')?.textContent).toBe('太冷了');
    expect(view.state.doc).toBe(doc);
    clear();
    view.dispatch(view.state.tr.insertText('标题', 1));
    expect(view.dom.querySelector('p:last-child .review-delete')).toBeTruthy();
    rich.decorate(view, parser);
    expect(view.dom.querySelector('[data-review-index],.ai-ghost')).toBeNull();
    expect(view.state.doc.textContent).toBe(`标题链接${original}`);
  } finally {
    view.destroy();
  }
});

it('keeps Milkdown review insertions on the correct side of a paragraph break', async () => {
  const root = document.body.appendChild(document.createElement('div'));
  const editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root);
      ctx.set(defaultValueCtx, '深圳天气\n\n**加粗**与[链接](https://example.org)\n\n最后一段');
    })
    .use(commonmark)
    .use($prose(() => rich.review.plugin))
    .create();
  try {
    const markdown = editor.action(getMarkdown());
    const view = editor.ctx.get(editorViewCtx);
    const parser = editor.ctx.get(remarkCtx);
    const { doc, selection } = view.state;
    const [first, second, last] = view.dom.querySelectorAll('p');
    const reveal = vi.fn();
    first.scrollIntoView = reveal;
    const show = (after: string, scroll = false) => {
      rich.decorate(view, parser, reviewMarks(compareDocument(markdown, after), {}, 0, 'diff', scroll));
    };
    show(markdown.replace('深圳天气', '深圳天气！'), true);
    expect(reveal).toHaveBeenCalledOnce();
    expect(first.textContent).toBe('深圳天气！');
    expect(second.textContent).toBe('加粗与链接');

    show(markdown.replace('\n\n最后一段', '。\n\n最后一段'));
    expect(second.textContent).toBe('加粗与链接。');
    expect(last.textContent).toBe('最后一段');

    show(markdown.replace('加粗', '新加粗'));
    expect(first.textContent).toBe('深圳天气');
    expect(second.textContent).toBe('新加粗与链接');
    expect(view.state.doc).toBe(doc);
    expect(view.state.selection.eq(selection)).toBe(true);
    expect(editor.action(getMarkdown())).toBe(markdown);
    rich.decorate(view, parser);
    expect(view.dom.querySelector('[data-review-index]')).toBeNull();
    expect(second.querySelector('strong')?.textContent).toBe('加粗');
    expect(second.querySelector('a')?.textContent).toBe('链接');
  } finally {
    await editor.destroy();
    root.remove();
  }
});

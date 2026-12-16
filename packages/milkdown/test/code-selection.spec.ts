import { tokenizeCode } from '../src/cherry/engine';
import { expect, it, vi } from 'vite-plus/test';
import { editorViewCtx } from '@milkdown/kit/core';
import { undo } from '@milkdown/kit/prose/history';
import * as editorDom from '../src/wysiwyg/editor-dom';
import { createTestEditor } from './helpers/create-editor';

it.each(['forward', 'backward'])(
  'preserves a %s composed code-word selection on mouse activation',
  async (direction) => {
    const root = document.body.appendChild(document.createElement('div'));
    const instance = await createTestEditor({ el: root, value: '```typescript\nconst answer = 42;\n```' });
    const selection = document.getSelection()!;
    const descriptor = Object.getOwnPropertyDescriptor(selection, 'direction');
    try {
      instance.editor.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        view.focus();
        const code = view.dom.querySelector<HTMLElement>('.cherry-milkdown-code-block__content')!;
        const text = code.querySelector('.token.keyword')!.firstChild!;
        const range = document.createRange();
        range.setStart(text, 0);
        range.setEnd(text, 5);
        // jsdom does not expose composed ranges; the browser regression covers native selection.
        vi.spyOn(editorDom, 'editorSelectionRange').mockReturnValue(range);
        Object.defineProperty(selection, 'direction', { configurable: true, value: direction });
        code.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0, detail: 2 }));
        expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)).toBe('const');
        expect(view.state.selection.anchor > view.state.selection.head).toBe(direction === 'backward');
        view.dispatch(view.state.tr.insertText('let'));
        expect(view.state.doc.firstChild!.textContent).toBe('let answer = 42;');
        expect(undo(view.state, view.dispatch)).toBe(true);
        expect(view.state.doc.firstChild!.textContent).toBe('const answer = 42;');
      });
    } finally {
      if (descriptor) Object.defineProperty(selection, 'direction', descriptor);
      else Reflect.deleteProperty(selection, 'direction');
      vi.restoreAllMocks();
      await instance.destroy();
      root.remove();
    }
  },
);

vi.mock(import('../src/cherry/engine'), async (load) => {
  const engine = await load();
  return { ...engine, tokenizeCode: vi.fn(engine.tokenizeCode) };
});

it('maps untouched code highlights and refreshes only the changed block', async () => {
  const root = document.body.appendChild(document.createElement('div'));
  const instance = await createTestEditor({
    el: root,
    value: 'Intro\n\n```js\nconst a = 1;\n```\n\n```js\nconst b = 2;\n```',
  });
  try {
    instance.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const tokenize = vi.mocked(tokenizeCode);
      tokenize.mockClear();
      view.dispatch(view.state.tr.insertText('x', 1));
      expect(tokenize).not.toHaveBeenCalled();
      const pos = view.state.doc.firstChild!.nodeSize;
      view.dispatch(view.state.tr.setNodeAttribute(pos, 'language', 'python'));
      expect(tokenize).toHaveBeenCalledExactlyOnceWith('const a = 1;', 'python');
      tokenize.mockClear();
      view.dispatch(view.state.tr.insertText('x', pos + 1));
      expect(tokenize).toHaveBeenCalledExactlyOnceWith('xconst a = 1;', 'python');
      view.dispatch(view.state.tr.setBlockType(pos, pos + 2, view.state.schema.nodes.paragraph!));
      expect(view.dom.querySelector('p .token')).toBeNull();
      expect(view.dom.querySelector('.token.keyword')?.textContent).toBe('const');
    });
  } finally {
    await instance.destroy();
    root.remove();
  }
});

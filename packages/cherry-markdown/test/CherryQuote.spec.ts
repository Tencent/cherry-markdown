import { describe, expect, it, vi } from 'vite-plus/test';
import Cherry from '../src/index.core';

describe('Cherry quote toolbar', () => {
  it.each([
    [
      'paragraphs',
      'First paragraph.\n\nSecond paragraph.',
      '> First paragraph.\n\n> Second paragraph.',
      'First paragraph.\n\nSecond paragraph.',
    ],
    [
      'list items',
      '- First item\n  Continuation\n\n- Second item',
      '> - First item\n>   Continuation\n\n> - Second item',
      '- First item\n  Continuation\n\n- Second item',
    ],
    ['a quote with a bare marker line', '> one\n>\n> two', 'one\n\ntwo', '> one\n\n> two'],
    ['a quote after a full-width space', '\u3000> text', '\u3000text', '> \u3000text'],
    ['an empty quote', '> ', ' ', '>  '],
  ])('toggles %s on each click', (_label, value, afterFirstClick, afterSecondClick) => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    const host = document.createElement('div');
    host.id = 'quote-toolbar-editor';
    document.body.appendChild(host);
    const editor = new Cherry({
      id: host.id,
      value,
      toolbars: { toolbar: ['quote'], bubble: false, float: false },
    });
    try {
      const view = editor.getCodeMirror();
      const quoteButton = host.querySelector<HTMLElement>('.cherry-toolbar-blockquote')!;
      view.dispatch({ selection: { anchor: 0, head: value.length } });

      quoteButton.click();
      expect(editor.getMarkdown()).toBe(afterFirstClick);

      quoteButton.click();
      expect(editor.getMarkdown()).toBe(afterSecondClick);
    } finally {
      editor.destroy();
      host.remove();
      vi.unstubAllGlobals();
    }
  });
});

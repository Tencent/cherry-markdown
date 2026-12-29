import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import Cherry from '../src/index.core';

describe('Cherry editor document value', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('ignores Markdown hyphens when counting words but keeps hyphenated terms together', () => {
    const host = document.createElement('div');
    host.id = 'word-count-editor';
    document.body.appendChild(host);
    const cherry = new Cherry({ id: host.id, value: '- 中文\n- state-of-the-art\n\n---\n\n- test' });

    try {
      expect(cherry.editor.wordCount(1)).toMatchObject({ words: 4 });
      expect(cherry.editor.wordCount(3)).toMatchObject({ chineseWords: 2, englishWords: 2 });
      cherry.setValue('| --- | :---: | ---: |');
      expect(cherry.editor.wordCount(1)).toMatchObject({ words: 0 });
      expect(cherry.editor.wordCount(3)).toMatchObject({ englishWords: 0 });
    } finally {
      cherry.destroy();
      host.remove();
    }
  });

  it('counts blank lines in the document without treating them as paragraphs', () => {
    const host = document.createElement('div');
    host.id = 'word-count-lines';
    document.body.appendChild(host);
    const cherry = new Cherry({ id: host.id, value: 'one\n\ntwo' });

    try {
      expect(cherry.editor.wordCount(1)).toMatchObject({ words: 2, lines: 3 });
      expect(cherry.editor.wordCount(2)).toMatchObject({ paragraphs: 2 });
      cherry.setValue('\none\n   \n\n');
      expect(cherry.editor.wordCount(1)).toMatchObject({ words: 1, lines: 5 });
      cherry.setValue('');
      expect(cherry.editor.wordCount(1)).toMatchObject({ words: 0, lines: 1 });
    } finally {
      cherry.destroy();
      host.remove();
    }
  });

  it('returns the new content immediately after an update or clear', () => {
    const host = document.createElement('div');
    host.id = 'current-value-editor';
    document.body.appendChild(host);
    const editor = new Cherry({ id: host.id, value: 'Old content' });

    try {
      editor.setValue('New content');
      expect(editor.getValue()).toBe('New content');
      editor.setValue('');
      expect(editor.getValue()).toBe('');
    } finally {
      editor.destroy();
      host.remove();
    }
  });

  it('keeps the document unchanged when reloading CRLF Markdown with keepCursor', () => {
    const host = document.createElement('div');
    host.id = 'reload-crlf';
    document.body.appendChild(host);
    const value = '| name |\r\n| --- |\r\n| Cherry |';
    const editor = new Cherry({ id: host.id, value });

    try {
      const view = editor.getCodeMirror();
      const { doc } = view.state;
      editor.setMarkdown(value, true);
      expect(editor.getMarkdown()).toBe('| name |\n| --- |\n| Cherry |');
      expect(view.state.doc).toBe(doc);
    } finally {
      editor.destroy();
      host.remove();
    }
  });

  it('keeps the selection on the same word after a CRLF update', () => {
    const host = document.createElement('div');
    host.id = 'update-crlf';
    document.body.appendChild(host);
    const editor = new Cherry({ id: host.id, value: 'one\n\ntwo\n' });

    try {
      const view = editor.getCodeMirror();
      view.dispatch({ selection: { anchor: 5, head: 8 } });
      editor.setValue('one more\r\n\r\ntwo\r\n', true);
      expect(editor.getValue()).toBe('one more\n\ntwo\n');
      const { from, to } = view.state.selection.main;
      expect(view.state.sliceDoc(from, to)).toBe('two');
    } finally {
      editor.destroy();
      host.remove();
    }
  });
});

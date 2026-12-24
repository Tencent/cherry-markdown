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
});

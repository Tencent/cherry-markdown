import { describe, expect, it, vi } from 'vite-plus/test';
import Cherry from '../src/index.core';

describe('Cherry insert', () => {
  it.each([true, false])('uses editor offsets after inserting CRLF text (select: %s)', (select) => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const host = document.createElement('div');
    host.id = 'multiline-insert-editor';
    document.body.appendChild(host);
    const editor = new Cherry({ id: host.id, value: 'x' });
    try {
      editor.insert('a\r\nb\r\n', select, [0, 1], false);
      const { state } = editor.getCodeMirror();
      expect(state.doc.toString()).toBe('xa\nb\n');
      expect(state.selection.main.to).toBe(state.doc.length);
      expect(state.selection.main.from).toBe(select ? 1 : state.doc.length);
    } finally {
      editor.destroy();
      host.remove();
      vi.unstubAllGlobals();
    }
  });
});
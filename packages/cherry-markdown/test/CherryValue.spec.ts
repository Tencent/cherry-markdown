import { describe, expect, it, vi } from 'vite-plus/test';
import Cherry from '../src/index.core';

describe('Cherry editor document value', () => {
  it('returns the new content immediately after an update or clear', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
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
      vi.unstubAllGlobals();
    }
  });
});

import { describe, expect, it, vi } from 'vite-plus/test';
import Cherry from '../src/index.core';

describe('Cherry table of contents', () => {
  it.each(['default', 'none'] as const)('keeps linked heading text in %s anchor mode', (anchorStyle) => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const host = document.createElement('div');
    host.id = 'linked-heading-editor';
    document.body.appendChild(host);
    const editor = new Cherry({
      id: host.id,
      value: '# [Guide](https://example.com/)',
      engine: { syntax: { header: { anchorStyle } } },
    });
    try {
      expect(editor.getToc()[0]?.text).toBe('<a href="https://example.com/">Guide</a>');
    } finally {
      editor.destroy();
      host.remove();
      vi.unstubAllGlobals();
    }
  });
});

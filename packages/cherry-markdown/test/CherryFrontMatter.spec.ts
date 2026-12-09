import { describe, expect, it, vi } from 'vite-plus/test';
import Cherry from '../src/index.core';

describe('Cherry front matter updates', () => {
  it.each([{}, { title: 'Example' }])('updates an empty front matter block with %j', (data) => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const host = document.createElement('div');
    host.id = 'empty-frontmatter-editor';
    document.body.appendChild(host);
    const editor = new Cherry({ id: host.id, value: '---\n---\n# Body\n\n---\nAfter' });
    try {
      editor.setFrontMatter(data);
      expect(editor.getCodeMirror().state.doc.toString()).toBe(
        'title' in data ? '---\ntitle: Example\n---\n# Body\n\n---\nAfter' : '# Body\n\n---\nAfter',
      );
    } finally {
      editor.destroy();
      host.remove();
      vi.unstubAllGlobals();
    }
  });
});
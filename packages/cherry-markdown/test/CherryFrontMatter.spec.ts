import { describe, expect, it, vi } from 'vite-plus/test';
import Cherry from '../src/index.core';

describe('Cherry front matter updates', () => {
  it.each([
    { 'og:title': 'Example', description: 'Text: details' },
    { 'metadata\nsource': 'Example', title: 'Document' },
  ])('preserves metadata keys containing delimiters with %j', (data) => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const host = document.createElement('div');
    host.id = 'metadata-keys-editor';
    document.body.appendChild(host);
    const editor = new Cherry({ id: host.id, value: '# Body' });
    try {
      expect(editor.setFrontMatter(data)).toEqual(data);
      expect(editor.getFrontMatter()).toEqual(data);
      expect(editor.getValue().endsWith('\n---\n# Body')).toBe(true);
    } finally {
      editor.destroy();
      host.remove();
      vi.unstubAllGlobals();
    }
  });

  it('preserves namespaced metadata when merging with readable front matter', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const host = document.createElement('div');
    host.id = 'merge-metadata-keys-editor';
    document.body.appendChild(host);
    const editor = new Cherry({ id: host.id, value: '---\ntitle: Original\n---\n# Body' });
    const expected = { title: 'Original', 'og:title': 'Example' };
    try {
      expect(editor.setFrontMatter({ 'og:title': 'Example' }, { merge: true })).toEqual(expected);
      expect(editor.getFrontMatter()).toEqual(expected);
      expect(editor.getValue().endsWith('\n---\n# Body')).toBe(true);
    } finally {
      editor.destroy();
      host.remove();
      vi.unstubAllGlobals();
    }
  });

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

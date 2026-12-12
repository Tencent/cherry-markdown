import { describe, expect, it, vi } from 'vite-plus/test';
import Cherry from '../src/index.core';

describe('Cherry document event listeners', () => {
  it('removes the callback passed to on without removing other listeners', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const host = document.createElement('div');
    host.id = 'event-listener-editor';
    document.body.appendChild(host);
    const editor = new Cherry({ id: host.id, value: 'Original' });
    const removed = vi.fn();
    const retained = vi.fn();
    try {
      editor.on('afterChange', removed);
      editor.on('afterChange', retained);
      editor.setValue('# First');
      await vi.waitFor(() => expect(removed).toHaveBeenCalledWith('# First', expect.any(String)));

      editor.off('afterChange', removed);
      removed.mockClear();
      editor.setValue('# Second');
      await vi.waitFor(() => expect(retained).toHaveBeenCalledWith('# Second', expect.any(String)));
      expect(removed).not.toHaveBeenCalled();
    } finally {
      editor.destroy();
      host.remove();
      vi.unstubAllGlobals();
    }
  });
});
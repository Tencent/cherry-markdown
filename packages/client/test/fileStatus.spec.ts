// @vitest-environment jsdom
import { createApp, nextTick } from 'vue';
import { createPinia } from 'pinia';
import { expect, it, vi } from 'vitest';
import { useFileStore } from '@/store';
import { revealFile } from '@/services/revealFile';
import FileStatus from '@/components/status-bar/FileStatus';

vi.mock('@/services/revealFile', () => ({ revealFile: vi.fn() }));

it('reveals the current file and offers no folder action for an untitled draft', async () => {
  const root = document.createElement('div');
  const app = createApp(FileStatus).use(createPinia());
  app.mount(root);
  try {
    const files = useFileStore();
    files.activateFile('/docs/设计.v2.md', false);
    await nextTick();
    const button = root.querySelector('button')!;
    expect(button.textContent).toBe('设计.v2.md');
    expect(button.title).toContain('/docs/设计.v2.md');
    expect(button.querySelector('.file-unsaved')).toBeNull();
    files.dirty = true;
    await nextTick();
    expect(button.querySelector('.status-file-name + .file-unsaved')).not.toBeNull();
    files.dirty = false;
    await nextTick();
    expect(button.querySelector('.file-unsaved')).toBeNull();
    button.click();
    expect(revealFile).toHaveBeenCalledWith('/docs/设计.v2.md');
    files.startUntitledDraft();
    files.dirty = true;
    await nextTick();
    expect(root.querySelector('button')).toBeNull();
    expect(root.querySelector('.status-file-name + .file-unsaved')).not.toBeNull();
    expect(root.textContent).toBe(files.untitledDraft?.name);
  } finally {
    app.unmount();
  }
});

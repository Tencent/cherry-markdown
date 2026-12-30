// @vitest-environment jsdom
import { reactive, nextTick } from 'vue';
import { expect, it, vi } from 'vitest';
import { useWindowLifecycle } from '@/composables/useWindowLifecycle';

const { setTitle, close } = vi.hoisted(() => ({ setTitle: vi.fn(async () => {}), close: vi.fn() }));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ setTitle, close, onCloseRequested: async () => () => {} }),
}));
const files = reactive({
  currentFilePath: '/notes/设计.v2.md' as string | null,
  untitledDraft: { name: '未命名.md' },
  dirty: false,
});
vi.mock('@/store', () => ({ useFileStore: () => files }));

it('keeps the full native title independent of unsaved changes', async () => {
  const lifecycle = useWindowLifecycle({ prepareClose: async () => true });
  await lifecycle.mountWindowLifecycle();
  try {
    files.dirty = true;
    await nextTick();
    files.currentFilePath = null;
    await nextTick();
    expect(setTitle.mock.calls).toEqual([['设计.v2.md'], ['未命名.md']]);
  } finally {
    lifecycle.cleanupWindowLifecycle();
  }
});

it('routes Cmd+Q and Cmd+W through window close without a native menu', async () => {
  const lifecycle = useWindowLifecycle({ prepareClose: async () => true });
  const press = (key: string, options: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key, metaKey: true, cancelable: true, ...options }));
  await lifecycle.mountWindowLifecycle();
  try {
    expect(press('q')).toBe(false);
    expect(press('w')).toBe(false);
    press('q', { repeat: true });
    press('w', { shiftKey: true });
    press('q', { metaKey: false, ctrlKey: true });
    expect(close).toHaveBeenCalledTimes(2);
  } finally {
    lifecycle.cleanupWindowLifecycle();
  }
  expect(press('q')).toBe(true);
  expect(close).toHaveBeenCalledTimes(2);
});

import { ref } from 'vue';
import { beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import { useFileStore, type EditorEngine } from '../src/store';
import { createSerialQueue } from '../src/services/editorSession';
import { useAppFileOperations } from '../src/components/composables/useAppFileOperations';

vi.mock('@tauri-apps/api/core', () => ({ invoke: async () => null }));
vi.mock('@tauri-apps/plugin-fs', () => ({ readTextFile: vi.fn(), writeTextFile: vi.fn() }));
vi.mock('../src/utils/notifications', () => ({ notifyInfo: vi.fn(), notifyError: vi.fn(), notifySuccess: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
  setActivePinia(createPinia());
});

function setup() {
  const store = useFileStore();
  store.setCurrentFilePath('/a.md');
  const text = ref('before');
  const editor = {
    activeEngine: ref<EditorEngine>('cherry'),
    switchEngine: vi.fn(async () => true),
    getMarkdown: () => text.value,
    setMarkdown: vi.fn((content: string) => {
      text.value = content;
    }),
    scrollPreviewToTop: vi.fn(),
    run: createSerialQueue(),
  };
  const versions = {
    beginDraft: vi.fn(),
    onContentChanged: vi.fn(),
    flushNow: vi.fn(async () => true),
    savedToDisk: vi.fn(async () => undefined),
  };
  const operations = useAppFileOperations({ editor, versions, updateTitle: async () => undefined });
  return { operations, editor, versions, text, store };
}

it('keeps the old path and document on snapshot failure, then retries an empty file', async () => {
  const { store, versions, editor, operations } = setup();
  vi.mocked(readTextFile).mockResolvedValue('');
  versions.flushNow.mockResolvedValueOnce(false);
  expect(await operations.openFile('/b.md')).toBe(false);
  expect(store.currentFilePath).toBe('/a.md');
  expect(editor.setMarkdown).not.toHaveBeenCalled();
  expect(await operations.openFile('/b.md')).toBe(true);
  expect(store.currentFilePath).toBe('/b.md');
  expect(editor.setMarkdown).toHaveBeenCalledWith('', true);
});

it('cancels closing when flushing fails or the text changes mid-write', async () => {
  const { operations, versions, text } = setup();
  versions.flushNow.mockResolvedValueOnce(false).mockImplementationOnce(async () => {
    text.value = 'later';
    return true;
  });
  expect(await operations.prepareClose()).toBe(false);
  expect(await operations.prepareClose()).toBe(false);
  expect(operations.closing.value).toBe(false);
  expect(await operations.prepareClose()).toBe(true);
  expect(operations.closing.value).toBe(true);
});

it('keeps edits made while writing to disk dirty and queues them for the active file', async () => {
  const { operations, versions, text } = setup();
  vi.mocked(writeTextFile).mockImplementationOnce(async () => {
    text.value = 'after';
  });
  await operations.saveMarkdown();
  expect(writeTextFile).toHaveBeenCalledWith('/a.md', 'before');
  expect(operations.dirty.value).toBe(true);
  expect(versions.onContentChanged).toHaveBeenCalledWith('after');
});

it('rejects stale recovery actions after changing documents', async () => {
  const { operations, editor } = setup();
  const revision = operations.revision.value;
  vi.mocked(readTextFile).mockResolvedValue('B');
  await operations.openFile('/b.md');
  expect(await operations.applyVersion('A', revision)).toBe(false);
  expect(editor.getMarkdown()).toBe('B');
});

it('waits for Cherry before writing a large document', async () => {
  const { operations, editor } = setup();
  editor.activeEngine.value = 'milkdown';
  vi.mocked(readTextFile).mockResolvedValue('x'.repeat(205000));
  editor.switchEngine.mockResolvedValueOnce(false);
  expect(await operations.openFile('/large.md')).toBe(false);
  expect(editor.switchEngine).toHaveBeenCalledWith('cherry');
  expect(editor.setMarkdown).not.toHaveBeenCalled();
});

it.each([
  ['No such file or directory (os error 2)', false],
  ['Permission denied (os error 13)', true],
  ['Device temporarily unavailable', true],
])('detaches an unreadable startup file without losing recoverable history: %s', async (reason, keep) => {
  const { operations, store, editor } = setup();
  store.addRecentFile('/a.md');
  vi.mocked(readTextFile).mockRejectedValueOnce(new Error(reason));
  await operations.restoreInitialFile();
  expect(store.currentFilePath).toBeNull();
  expect(localStorage.removeItem).toHaveBeenCalledWith('cherry_markdown_last_opened_file');
  expect(store.recentFiles.some((file) => file.path === '/a.md')).toBe(keep);
  expect(editor.setMarkdown).not.toHaveBeenCalled();
  expect(writeTextFile).not.toHaveBeenCalled();
  await operations.restoreInitialFile();
  expect(readTextFile).toHaveBeenCalledTimes(1);
});

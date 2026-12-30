import { effectScope, nextTick, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, expect, it, vi } from 'vitest';
import { save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import { useDocumentRecovery } from '@/composables/useDocumentRecovery';
import { notifyAction, dismissNotify } from '@/utils/notifications';
import { useFileStore, type EditorEngine } from '@/store';
import { clearFile, deleteVersion, saveLatest } from '@/services/localVersions';
import { createSnapshotQueue } from '@/services/snapshotQueue';
import { createSerialQueue } from '@/services/editorSession';
import { useDocumentOperations } from '@/composables/useDocumentOperations';

vi.mock('@/services/localVersions', () => ({ clearFile: vi.fn(), deleteVersion: vi.fn(), saveLatest: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: async () => null }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: vi.fn() }));
vi.mock('@tauri-apps/plugin-fs', () => ({ readTextFile: vi.fn(), writeTextFile: vi.fn() }));
vi.mock('@/utils/notifications', () => ({
  notifyAction: vi.fn(),
  dismissNotify: vi.fn(),
  notifyInfo: vi.fn(),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
  setActivePinia(createPinia());
});

function setup(startup = false) {
  if (startup) {
    vi.spyOn(localStorage, 'getItem').mockImplementation((key) =>
      key === 'cherry_markdown_last_opened_file' ? '/a.md' : null,
    );
  }
  const store = useFileStore();
  if (!startup) store.activateFile('/a.md', false);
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
    beginDocument: vi.fn(),
    refreshHasVersion: vi.fn(),
    onContentChanged: vi.fn(),
    flushNow: vi.fn(async () => true),
    savedToDisk: vi.fn(async () => undefined),
  };
  const operations = useDocumentOperations({ editor, versions });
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

it('checkpoints the live draft before a review edit and never writes the disk file', async () => {
  const { operations, text, versions } = setup();
  text.value = 'unsaved';
  expect(await operations.applyVersion('reviewed', operations.revision.value, 'ai', 'model-A')).toBe(true);
  expect(versions.onContentChanged).toHaveBeenCalledWith('reviewed', 'model-A');
  expect(saveLatest).toHaveBeenCalledWith('/a.md', 'unsaved', undefined, 'ai');
  expect(text.value).toBe('reviewed');
  expect(operations.dirty.value).toBe(true);
  expect(writeTextFile).not.toHaveBeenCalled();
});
it('aborts a restore if the checkpoint fails or a later edit arrives', async () => {
  const { operations, text } = setup();
  vi.mocked(saveLatest)
    .mockRejectedValueOnce(new Error('quota'))
    .mockImplementationOnce(async () => {
      text.value = 'later';
      return 1;
    });
  expect(await operations.applyVersion('old', 0, 'history')).toBe(false);
  expect(text.value).toBe('before');
  expect(await operations.applyVersion('old', 0, 'history')).toBe(false);
  expect(text.value).toBe('later');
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
  const { operations, store, editor } = setup(true);
  expect(store.currentFilePath).toBeNull();
  store.recentFiles.push({ path: '/a.md', name: 'a.md', lastAccessed: 1 });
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

it.each(['render', 'switch'])('detaches the startup path after a failed %s', async (failure) => {
  const { operations, editor, store } = setup(true);
  expect(store.currentFilePath).toBeNull();
  store.recentFiles.push({ path: '/a.md', name: 'a.md', lastAccessed: 1 });
  vi.mocked(readTextFile).mockResolvedValue('x'.repeat(205000));
  if (failure === 'switch') {
    editor.activeEngine.value = 'milkdown';
    editor.switchEngine.mockResolvedValue(false);
  } else {
    editor.setMarkdown.mockImplementation(() => {
      throw new Error('render failed');
    });
  }
  await operations.restoreInitialFile();
  expect(store.currentFilePath).toBeNull();
  expect(store.recentFiles[0].path).toBe('/a.md');
  vi.mocked(save).mockResolvedValue(null);
  await operations.saveMarkdown();
  expect(save).toHaveBeenCalledOnce();
  expect(writeTextFile).not.toHaveBeenCalled();
});

it('does not reload the active file or reset undo history', async () => {
  const { operations, editor } = setup();
  operations.handleDocumentChange(editor.getMarkdown());
  await operations.openFile('/a.md');
  expect(readTextFile).not.toHaveBeenCalled();
  expect(editor.setMarkdown).not.toHaveBeenCalled();
  expect(operations.dirty.value).toBe(true);
});

it('rejects a save queued for a document that has since been replaced', async () => {
  const { operations, store } = setup();
  vi.mocked(readTextFile).mockResolvedValue('B');
  const opening = operations.openFile('/b.md');
  const saving = operations.saveMarkdown();
  expect(await opening).toBe(true);
  expect(store.currentFilePath).toBe('/b.md');
  expect((await saving).success).toBe(false);
  expect(writeTextFile).not.toHaveBeenCalled();
});

it('keeps and saves edits made while the next file is being read', async () => {
  const { operations, store, text } = setup();
  vi.mocked(readTextFile).mockImplementationOnce(async () => {
    text.value = 'updated A';
    operations.handleDocumentChange(text.value);
    return 'B';
  });
  const opening = operations.openFile('/b.md');
  const saving = operations.saveMarkdown();
  expect(await opening).toBe(false);
  expect((await saving).success).toBe(true);
  expect(store.currentFilePath).toBe('/a.md');
  expect(writeTextFile).toHaveBeenCalledWith('/a.md', 'updated A');
});

it('creates a clean editor history and saves a new draft only after choosing a path', async () => {
  const { operations, store, text, editor, versions } = setup();
  expect(await operations.newFile()).toBe(true);
  expect(versions.flushNow).toHaveBeenCalledOnce();
  expect(editor.setMarkdown).toHaveBeenCalledWith('', true);
  expect(store.currentFilePath).toBeNull();
  text.value = 'draft';
  operations.handleDocumentChange(text.value);
  vi.mocked(save).mockResolvedValueOnce(null).mockResolvedValueOnce('/new.md');
  expect((await operations.saveMarkdown()).success).toBe(false);
  expect(writeTextFile).not.toHaveBeenCalled();
  expect(store.untitledDraft).not.toBeNull();
  expect(operations.dirty.value).toBe(true);
  await operations.saveMarkdown();
  expect(writeTextFile).toHaveBeenCalledWith('/new.md', 'draft');
  expect(store.currentFilePath).toBe('/new.md');
  expect(store.untitledDraft).toBeNull();
  expect(operations.dirty.value).toBe(false);
});

it.each([true, false])('assigns edits during Save As to only the final path (success=%s)', async (success) => {
  const { operations, store, versions, text } = setup();
  const snapshots: unknown[] = [];
  versions.onContentChanged.mockImplementation((content) => snapshots.push([store.currentFilePath, content]));
  vi.mocked(save).mockResolvedValue('/copy.md');
  vi.mocked(writeTextFile).mockImplementationOnce(async () => {
    text.value = 'later';
    operations.handleDocumentChange(text.value);
    if (!success) throw new Error('disk full');
  });
  expect((await operations.saveAsNewMarkdown()).success).toBe(success);
  expect(writeTextFile).toHaveBeenCalledWith('/copy.md', 'before');
  const target = success ? '/copy.md' : '/a.md';
  expect(store.currentFilePath).toBe(target);
  expect(snapshots).toEqual([[target, 'later']]);
  expect(operations.dirty.value).toBe(true);
});

it('retains unsaved content and the previous file on write failure', async () => {
  const { operations, store, text } = setup();
  operations.handleDocumentChange(text.value);
  vi.mocked(writeTextFile).mockRejectedValueOnce(new Error('disk full'));
  expect((await operations.saveMarkdown()).success).toBe(false);
  expect(operations.dirty.value).toBe(true);
  expect(text.value).toBe('before');
  expect(store.currentFilePath).toBe('/a.md');
});

it.each(['open', 'new'])('restores the original document after a partial %s', async (action) => {
  const { operations, editor, store, text } = setup();
  vi.mocked(readTextFile).mockResolvedValue('B');
  if (action === 'new') operations.handleDocumentChange(text.value);
  editor.setMarkdown.mockImplementationOnce((content) => {
    text.value = content;
    throw new Error('history reset failed');
  });

  expect(await (action === 'open' ? operations.openFile('/b.md') : operations.newFile())).toBe(false);
  expect(store.currentFilePath).toBe('/a.md');
  expect(operations.dirty.value).toBe(action === 'new');
  expect(text.value).toBe('before');
  await operations.saveMarkdown();
  expect(writeTextFile).toHaveBeenCalledWith('/a.md', 'before');
});

it('detaches the save path and cancels queued saves if rollback also fails', async () => {
  const { operations, editor, store, text } = setup();
  vi.mocked(readTextFile).mockResolvedValue('B');
  editor.setMarkdown.mockImplementation(() => {
    text.value = 'partial';
    throw new Error('render failed');
  });

  const opening = operations.openFile('/b.md');
  const queued = operations.saveMarkdown();
  expect(await opening).toBe(false);
  expect((await queued).success).toBe(false);
  expect(save).not.toHaveBeenCalled();
  expect(store.currentFilePath).toBeNull();
  expect(operations.dirty.value).toBe(true);
  vi.mocked(save).mockResolvedValue(null);
  await operations.saveMarkdown();
  expect(save).toHaveBeenCalledOnce();
  expect(writeTextFile).not.toHaveBeenCalled();
});

it.each(['draft', 'file'])('preserves unsaved %s text when leaving during history deletion', async (kind) => {
  const { operations, versions, text, store } = setup();
  if (kind === 'draft') await operations.newFile();
  const history = new Map<string, string>();
  const queue = createSnapshotQueue(async (key, content) => {
    history.set(key, content);
  }, vi.fn());
  const key = store.currentFilePath ?? 'draft';
  versions.onContentChanged.mockImplementation((content) => queue.schedule(store.currentFilePath ?? 'draft', content));
  versions.flushNow.mockImplementation(async () => {
    await queue.flushAll();
    return true;
  });
  text.value = 'unsaved';
  operations.handleDocumentChange(text.value);
  await versions.flushNow();
  expect(history.get(key)).toBe(text.value);
  vi.mocked(kind === 'draft' ? deleteVersion : clearFile).mockImplementation(async () => {
    history.clear();
  });

  const version = kind === 'draft' ? { id: 'latest', content: text.value } : null;
  const deletion = operations.removeHistory(version, operations.revision.value);
  const leaving = kind === 'draft' ? operations.prepareClose() : operations.newFile();
  expect(await deletion).toBe(true);
  if (version) expect(deleteVersion).toHaveBeenCalledWith(version.id, version.content);
  else expect(clearFile).toHaveBeenCalledWith(key);
  expect(await leaving).toBe(true);
  expect(history.get(key)).toBe('unsaved');
  expect(writeTextFile).not.toHaveBeenCalled();
});

it('does not recreate deleted history for clean files or unrelated versions', async () => {
  const { operations, versions, text } = setup();
  await operations.removeHistory(null, operations.revision.value);
  expect(versions.onContentChanged).not.toHaveBeenCalled();
  operations.handleDocumentChange(text.value);
  versions.onContentChanged.mockClear();
  await operations.removeHistory({ id: 'old', content: 'older' }, operations.revision.value);
  expect(versions.onContentChanged).not.toHaveBeenCalled();
});

it('persists recent files once per open or save as', async () => {
  const { operations, store } = setup();
  const persist = vi.spyOn(store, 'saveState');
  vi.mocked(readTextFile).mockResolvedValue('b');
  await operations.openFile('/b.md');
  expect(persist).toHaveBeenCalledTimes(1);
  vi.mocked(save).mockResolvedValue('/c.md');
  await operations.saveAsNewMarkdown();
  expect(persist).toHaveBeenCalledTimes(2);
  expect(store.recentFiles.map((file) => file.path)).toEqual(['/b.md', '/c.md']);
  expect(store.currentFilePath).toBe('/c.md');
  expect(store.recentFiles[1].lastSaved).toEqual(expect.any(Number));
});

it('ignores stale recovery checks and dismisses a valid prompt on file switch', async () => {
  const { store, operations, versions, editor, text } = setup();
  const checkNewerLocalVersion = async () => ({
    filePath: '/a.md',
    content: 'local',
    size: 5,
    updatedAt: 2,
    diskMtime: 1,
    conflict: false,
  });
  vi.mocked(notifyAction).mockReturnValue(42);
  const scope = effectScope();
  const recovery = scope.run(() =>
    useDocumentRecovery({ ...editor, content: text }, operations, { ...versions, checkNewerLocalVersion }),
  )!;
  const stale = recovery.maybePromptRestore('/a.md');
  operations.revision.value += 1;
  await stale;
  expect(notifyAction).not.toHaveBeenCalled();
  await recovery.maybePromptRestore('/a.md');
  expect(notifyAction).toHaveBeenCalledOnce();
  store.activateFile('/b.md', false);
  await nextTick();
  expect(dismissNotify).toHaveBeenCalledWith(42);
  scope.stop();
});

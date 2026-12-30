import { effectScope, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { invoke } from '@tauri-apps/api/core';
import { readTextFile, writeTextFile, stat } from '@tauri-apps/plugin-fs';
import { save } from '@tauri-apps/plugin-dialog';
import { useFileStore } from '@/store';
import { useDocumentRecovery } from '@/composables/useDocumentRecovery';
import { notifyAction } from '@/utils/notifications';
import { useDocumentOperations } from '@/composables/useDocumentOperations';
import { useLocalVersioning } from '@/composables/useLocalVersioning';
import { createSerialQueue } from '@/services/editorSession';
import { DRAFT_KEY, getLatest, saveLatest, type LatestRecord } from '@/services/localVersions';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/plugin-fs', () => ({ readTextFile: vi.fn(), writeTextFile: vi.fn(), stat: vi.fn() }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: vi.fn() }));
vi.mock('@/services/localVersions', () => ({
  DRAFT_KEY: 'draft',
  saveLatest: vi.fn(),
  getLatest: vi.fn(),
  hasAnyVersion: async () => true,
}));
vi.mock('@/utils/notifications', () => ({
  notifyError: vi.fn(),
  notifyInfo: vi.fn(),
  notifyAction: vi.fn(),
  dismissNotify: vi.fn(),
  notifySuccess: vi.fn(),
}));

const snapshots = new Map<string, LatestRecord>();
const storage = new Map<string, string>();
const scopes: ReturnType<typeof effectScope>[] = [];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(invoke).mockResolvedValue(null);
  vi.mocked(stat).mockResolvedValue({ mtime: new Date(2000) } as Awaited<ReturnType<typeof stat>>);
  storage.clear();
  snapshots.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.mocked(readTextFile).mockResolvedValue('disk');
  vi.mocked(getLatest).mockImplementation(async (key) => snapshots.get(key) ?? null);
  vi.mocked(saveLatest).mockImplementation(async (filePath, content, draftId) => {
    const updatedAt = (snapshots.get(filePath)?.updatedAt ?? 0) + 1;
    snapshots.set(filePath, { filePath, content, draftId, updatedAt, size: content.length });
    return updatedAt;
  });
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.unstubAllGlobals();
});

// Keep storage across launches but recreate Pinia, the snapshot queue and editor state.
async function launch() {
  setActivePinia(createPinia());
  const scope = effectScope();
  scopes.push(scope);
  const versions = scope.run(useLocalVersioning)!;
  const files = useFileStore();
  const text = ref('');
  const editor = {
    activeEngine: ref<'cherry' | 'milkdown'>('cherry'),
    switchEngine: async () => true,
    getMarkdown: () => text.value,
    setMarkdown: (value: string) => {
      text.value = value;
    },
    scrollPreviewToTop: vi.fn(),
    run: createSerialQueue(),
  };
  const operations = useDocumentOperations({ editor, versions });
  const recovery = scope.run(() => useDocumentRecovery({ ...editor, content: text }, operations, versions))!;
  await operations.restoreInitialFile();
  if (files.currentFilePath) await recovery.maybePromptRestore(files.currentFilePath);
  function edit(value: string) {
    text.value = value;
    operations.handleDocumentChange(value);
  }
  return { operations, versions, files, text, edit };
}

it('resumes the same untitled draft ahead of the last file, including on repeated restarts', async () => {
  const first = await launch();
  await first.operations.openFile('/a.md');
  await first.operations.newFile();
  first.edit('未命名草稿');
  const id = first.versions.draftId;
  expect(await first.operations.prepareClose()).toBe(true);
  for (let i = 0; i < 2; i++) {
    const restored = await launch();
    expect(restored.versions.draftId).toBe(id);
    expect(restored.files.currentFilePath).toBeNull();
    expect(restored.files.untitledDraft).not.toBeNull();
    expect(restored.text.value).toBe('未命名草稿');
    expect(restored.operations.dirty.value).toBe(true);
    await restored.operations.prepareClose();
  }
  expect(writeTextFile).not.toHaveBeenCalled();
});

it.each(['changed', ''])('opens disk first and only applies the snapshot (%s) on request', async (value) => {
  const first = await launch();
  await first.operations.openFile('/a.md');
  first.edit(value);
  await first.versions.flushNow();
  const restored = await launch();
  expect(restored.files.currentFilePath).toBe('/a.md');
  expect(restored.text.value).toBe('disk');
  expect(restored.operations.dirty.value).toBe(false);
  expect(restored.versions.lastAutoSavedAt.value).toBeNull();
  expect(notifyAction).toHaveBeenCalledOnce();
  vi.mocked(notifyAction).mock.calls[0][1].onClick();
  await vi.waitFor(() => expect(restored.text.value).toBe(value), { interval: 1 });
  expect(restored.operations.dirty.value).toBe(true);
  expect(writeTextFile).not.toHaveBeenCalled();
  await restored.operations.saveMarkdown();
  expect(writeTextFile).toHaveBeenCalledWith('/a.md', value);
  vi.mocked(readTextFile).mockResolvedValue('later disk edit');
  const clean = await launch();
  expect(clean.operations.dirty.value).toBe(false);
  expect(clean.text.value).toBe('later disk edit');
  expect(await clean.versions.checkNewerLocalVersion('/a.md')).toBeNull();
});

it('keeps external changes and offers the unsaved snapshot even with a newer disk timestamp', async () => {
  const first = await launch();
  await first.operations.openFile('/a.md');
  first.edit('local');
  await first.operations.prepareClose();
  vi.mocked(readTextFile).mockResolvedValue('external');
  const restored = await launch();
  expect(restored.text.value).toBe('external');
  expect(restored.operations.dirty.value).toBe(false);
  expect(await restored.versions.checkNewerLocalVersion('/a.md')).toMatchObject({ content: 'local', conflict: true });
  expect(writeTextFile).not.toHaveBeenCalled();
});

it('recovers a missing file as a detached draft and requires Save As', async () => {
  const first = await launch();
  await first.operations.openFile('/a.md');
  first.edit('local');
  await first.operations.prepareClose();
  vi.mocked(readTextFile).mockRejectedValue(new Error('No such file or directory (os error 2)'));
  const restored = await launch();
  expect(restored.text.value).toBe('local');
  expect(restored.files.currentFilePath).toBeNull();
  expect(restored.operations.dirty.value).toBe(true);
  vi.mocked(save).mockResolvedValue(null);
  await restored.operations.saveMarkdown();
  expect(save).toHaveBeenCalledOnce();
  expect(writeTextFile).not.toHaveBeenCalled();
  await restored.operations.prepareClose();
  expect((await launch()).text.value).toBe('local');
});

it('keeps a draft after a cancelled save and clears recovery after Save As succeeds', async () => {
  const first = await launch();
  first.edit('from blank startup');
  await first.versions.flushNow();
  vi.mocked(save).mockResolvedValueOnce(null).mockResolvedValueOnce('/saved.md');
  await first.operations.saveMarkdown();
  const restored = await launch();
  expect(restored.text.value).toBe('from blank startup');
  await restored.operations.saveAsNewMarkdown();
  const clean = await launch();
  expect(clean.files.currentFilePath).toBe('/saved.md');
  expect(clean.operations.dirty.value).toBe(false);
});

it('never replays an unrelated draft or supersedes a file explicitly opened at launch', async () => {
  const first = await launch();
  first.edit('draft');
  await first.operations.prepareClose();
  const snapshot = snapshots.get(DRAFT_KEY)!;
  snapshots.set(DRAFT_KEY, { ...snapshot, draftId: 'other' });
  expect((await launch()).text.value).toBe('');
  snapshots.set(DRAFT_KEY, snapshot);
  vi.mocked(invoke).mockResolvedValueOnce('/requested.md');
  const restored = await launch();
  expect(restored.files.currentFilePath).toBe('/requested.md');
  expect(restored.text.value).toBe('disk');
  expect(restored.operations.dirty.value).toBe(false);
});

it('only remembers the autosave reference, and discards it when a clean document takes over', async () => {
  const first = await launch();
  first.edit('only in IndexedDB');
  await first.versions.flushNow();
  expect([...storage.values()].join('')).not.toContain('only in IndexedDB');
  expect(snapshots.get(DRAFT_KEY)?.content).toBe('only in IndexedDB');
  await first.operations.openFile('/next.md');
  const restored = await launch();
  expect(restored.files.currentFilePath).toBe('/next.md');
  expect(restored.text.value).toBe('disk');
  expect(restored.operations.dirty.value).toBe(false);
});

it('preserves recovery after a failed save and clears the dirty flag when disk already matches', async () => {
  const first = await launch();
  await first.operations.openFile('/a.md');
  first.edit('new text');
  vi.mocked(writeTextFile).mockRejectedValueOnce(new Error('disk full'));
  expect((await first.operations.saveMarkdown()).success).toBe(false);
  expect(await first.operations.prepareClose()).toBe(true);
  const restored = await launch();
  expect(restored.text.value).toBe('disk');
  expect(restored.operations.dirty.value).toBe(false);
  expect(notifyAction).toHaveBeenCalledOnce();
  vi.mocked(readTextFile).mockResolvedValue('new text');
  const clean = await launch();
  expect(clean.operations.dirty.value).toBe(false);
  expect(clean.text.value).toBe('new text');
  expect(notifyAction).toHaveBeenCalledOnce();
});

it('does not turn older history into an unsaved edit after the referenced snapshot disappears', async () => {
  const first = await launch();
  await first.operations.openFile('/a.md');
  first.edit('old');
  await first.versions.flushNow();
  const old = snapshots.get('/a.md')!;
  first.edit('new');
  await first.operations.prepareClose();
  snapshots.set('/a.md', old);
  const restored = await launch();
  expect(restored.text.value).toBe('disk');
  expect(restored.operations.dirty.value).toBe(false);
});

it('keeps an empty disk file clean across restarts when the user ignores the prompt', async () => {
  vi.mocked(readTextFile).mockResolvedValue('');
  const first = await launch();
  await first.operations.openFile('/a.md');
  first.edit('pending');
  await first.operations.prepareClose();
  for (const path of ['/a.md', null]) {
    vi.mocked(invoke).mockResolvedValueOnce(path);
    const opened = await launch();
    expect(opened.text.value).toBe('');
    expect(opened.operations.dirty.value).toBe(false);
    await opened.operations.prepareClose();
  }
  expect(notifyAction).toHaveBeenCalledTimes(2);
  expect(snapshots.get('/a.md')?.content).toBe('pending');
  expect(writeTextFile).not.toHaveBeenCalled();
});

it('keeps file-specific badges and exports the selected snapshot without changing the active editor', async () => {
  const { operations, files, edit, text } = await launch();
  await operations.openFile('/a.md');
  edit('local A');
  expect(files.unsavedPaths.has('/a.md')).toBe(true);
  await operations.openFile('/b.md');
  edit('local B');
  expect(files.unsavedPaths).toEqual(new Set(['/a.md', '/b.md']));
  vi.mocked(save).mockResolvedValueOnce('/copy.md');
  await operations.saveFileAs('/a.md');
  expect(writeTextFile).toHaveBeenCalledWith('/copy.md', 'local A');
  expect(files.currentFilePath).toBe('/b.md');
  expect(text.value).toBe('local B');
  await operations.saveMarkdown();
  expect(files.unsavedPaths).toEqual(new Set(['/a.md']));
  const restarted = await launch();
  expect(restarted.files.unsavedPaths).toEqual(new Set(['/a.md']));
  await restarted.operations.openFile('/a.md');
  expect(restarted.text.value).toBe('disk');
  expect(restarted.operations.dirty.value).toBe(false);
  expect(await restarted.versions.checkNewerLocalVersion('/a.md')).toMatchObject({ content: 'local A' });
});

it('exports a clean file from disk and refuses to overwrite the active document', async () => {
  const { operations, edit, text } = await launch();
  await operations.openFile('/a.md');
  edit('local A');
  vi.mocked(readTextFile).mockResolvedValue('disk B');
  vi.mocked(save).mockResolvedValueOnce('/a.md').mockResolvedValueOnce('/copy.md');
  await operations.saveFileAs('/b.md');
  expect(writeTextFile).not.toHaveBeenCalled();
  await operations.saveFileAs('/b.md');
  expect(writeTextFile).toHaveBeenCalledWith('/copy.md', 'disk B');
  expect(text.value).toBe('local A');
});

it('routes save as for a draft to the active editor and clears its badge on success', async () => {
  const { operations, files, edit } = await launch();
  edit('draft');
  const draft = files.untitledDraft!.path;
  vi.mocked(save).mockResolvedValueOnce(null).mockResolvedValueOnce('/named.md');
  await operations.saveFileAs(draft);
  expect(files.unsavedPaths.has(draft)).toBe(true);
  await operations.saveFileAs(draft);
  expect(writeTextFile).toHaveBeenCalledWith('/named.md', 'draft');
  expect(files.unsavedPaths.size).toBe(0);
});

import { createPinia, setActivePinia } from 'pinia';
import { effectScope, nextTick } from 'vue';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useDirectoryTree } from '@/composables/useDirectoryTree';
import { useDirectoryStore, usePreferencesStore } from '@/store';
import type { DirectoryNode, DirectoryStructureResult } from '@/types/directory';

const folder = (path: string): DirectoryNode => ({ path, name: path, type: 'directory' });
const file = (path: string): DirectoryNode => ({ path, name: path, type: 'file' });
const tree: Record<string, DirectoryNode[]> = {
  '/root': [folder('/root/a'), folder('/root/b'), { ...folder('/root/.hidden'), hidden: true }],
  '/root/a': [folder('/root/a/deep')],
  '/root/a/deep': [file('/root/a/deep/test.md')],
  '/next': [file('/next/readme.md')],
};
let scope: ReturnType<typeof effectScope>;
beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
  setActivePinia(createPinia());
  scope = effectScope();
});
afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
});
function setup() {
  const read = vi.fn(async (path: string): Promise<DirectoryStructureResult> => ({
    success: true,
    data: tree[path] ?? [],
  }));
  const manager = scope.run(() => useDirectoryTree(read))!;
  return { ...manager, read };
}
it('reads only expanded directories, caches empty folders and deduplicates pending reads', async () => {
  const { loadTree, toggleDirectory, read } = setup();
  await loadTree('/root');
  expect(read.mock.calls).toEqual([['/root']]);
  await Promise.all([toggleDirectory('/root/b'), toggleDirectory('/root/b'), toggleDirectory('/root/b')]);
  await toggleDirectory('/root/b');
  await toggleDirectory('/root/b');
  expect(read.mock.calls).toEqual([['/root'], ['/root/b']]);
});
it('restores visible expanded branches and defers hidden ones until shown', async () => {
  const prefs = usePreferencesStore();
  prefs.explorerShowHiddenItems = false;
  const store = useDirectoryStore();
  store.upsertDirectory('/root/.hidden');
  store.upsertDirectory('/root/a');
  const { loadTree, nodes, read } = setup();
  await loadTree('/root');
  expect(read.mock.calls).toEqual([['/root'], ['/root/a']]);
  expect(nodes.value).toHaveLength(2);
  prefs.preview = { ...prefs.display, explorerShowHiddenItems: true };
  await nextTick();
  expect(read).toHaveBeenLastCalledWith('/root/.hidden');
  expect(nodes.value).toHaveLength(3);
  expect(prefs.explorerShowHiddenItems).toBe(false);
  prefs.preview = null;
  expect(nodes.value).toHaveLength(2);
});
it('reveals nested files without scanning siblings or following another root', async () => {
  const { loadTree, revealFileInTree, read, nodes } = setup();
  await loadTree('/root');
  expect(await revealFileInTree('/root-other/a.md')).toBe(false);
  expect(await revealFileInTree('/root/a/deep/test.md')).toBe(true);
  expect(read.mock.calls).toEqual([['/root'], ['/root/a'], ['/root/a/deep']]);
  expect(nodes.value[0].children?.[0].children?.[0].path).toBe('/root/a/deep/test.md');
});
it('refreshes only expanded folders and invalidates collapsed caches', async () => {
  const { loadTree, read, toggleDirectory } = setup();
  await loadTree('/root');
  await toggleDirectory('/root/a');
  await toggleDirectory('/root/b');
  await toggleDirectory('/root/b');
  read.mockClear();
  await loadTree('/root');
  expect(read.mock.calls).toEqual([['/root'], ['/root/a']]);
  await toggleDirectory('/root/b');
  expect(read).toHaveBeenLastCalledWith('/root/b');
});
it('ignores delayed results from an earlier workspace', async () => {
  const { loadTree, read, currentDirPath, nodes } = setup();
  let finish!: (result: DirectoryStructureResult) => void;
  read.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const first = loadTree('/root');
  await loadTree('/next');
  finish({ success: true, data: tree['/root'] });
  await first;
  expect(currentDirPath.value).toBe('/next');
  expect(nodes.value).toEqual(tree['/next']);
});

it.each(['missing', 'denied', 'unavailable'] as const)('keeps folder retry available after %s', async (failure) => {
  const { read, loadTree, failedRoot, nodes } = setup();
  const store = useDirectoryStore();
  store.setCurrent('/root');
  read.mockResolvedValueOnce({ success: false, failure });
  await loadTree('/root');
  expect(failedRoot.value).toEqual({ path: '/root', reason: failure });
  expect(store.currentPath).toBe(failure === 'missing' ? null : '/root');
  await loadTree('/root');
  expect(failedRoot.value).toBeNull();
  expect(store.currentPath).toBe('/root');
  expect(nodes.value).toHaveLength(3);
});

it('expands and refreshes a cached parent after creating a folder without reading siblings', async () => {
  const { loadTree, toggleDirectory, refreshParent, read, nodes } = setup();
  await loadTree('/root');
  await toggleDirectory('/root/b');
  await toggleDirectory('/root/b');
  read.mockClear();
  read.mockResolvedValueOnce({ success: true, data: [folder('/root/b/new')] });
  await refreshParent('/root/b');
  expect(read.mock.calls).toEqual([['/root/b']]);
  expect(nodes.value[1].expanded).toBe(true);
  expect(nodes.value[1].children?.[0].path).toBe('/root/b/new');
  await refreshParent('/other/b');
  expect(read).toHaveBeenCalledTimes(1);
  await refreshParent('/root');
  expect(read).toHaveBeenCalledWith('/root');
});

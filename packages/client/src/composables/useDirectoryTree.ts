import { computed, ref, shallowReactive, watch, onScopeDispose } from 'vue';
import { useDirectoryStore, usePreferencesStore } from '@/store';
import { notifyError } from '@/utils/notifications';
import { loadDirectoryStructure } from '@/services/fileSystem';
import { normalizePath } from '@/utils/normalizePath';
import type { DirectoryNode, PathFailure } from '@/types/directory';

export function useDirectoryTree(read = loadDirectoryStructure) {
  const store = useDirectoryStore();
  const prefs = usePreferencesStore();
  const currentDirPath = ref<string | null>(null);
  const loading = ref(false);
  const failedRoot = ref<{ path: string; reason: PathFailure } | null>(null);
  const entries = shallowReactive(new Map<string, DirectoryNode[]>());
  // 刷新时保留现有行，等每个已展开的目录读完后单独替换。
  const stale = new Set<string>();
  const cached = (path: string) => entries.has(path) && !stale.has(path);
  const pending = shallowReactive(new Map<string, Promise<boolean>>());
  const expanded = computed(() => new Set(store.items.filter((item) => item.expanded).map((item) => item.path)));
  let request = 0;
  let disposed = false;
  onScopeDispose(() => {
    disposed = true;
    pending.clear();
  });

  const showHidden = computed(() => prefs.display.explorerShowHiddenItems);
  const visible = (path: string) => (entries.get(path) ?? []).filter((item) => showHidden.value || !item.hidden);
  const buildVisibleTree = (path: string): DirectoryNode[] =>
    visible(path).map((item) => {
      if (item.type !== 'directory') return item;
      const open = expanded.value.has(item.path);
      return {
        ...item,
        expanded: open,
        loading: pending.has(item.path),
        children: open ? buildVisibleTree(item.path) : undefined,
      };
    });
  const nodes = computed(() => (currentDirPath.value ? buildVisibleTree(currentDirPath.value) : []));

  // 每个路径仅保留一个在途请求。更换根目录时清空 pending，旧响应不能覆盖新目录。
  const ensureChildrenLoaded = (path: string): Promise<boolean> => {
    const running = pending.get(path);
    if (running) return running;
    if (cached(path)) return Promise.resolve(true);
    const task = read(path)
      .then((result) => {
        if (pending.get(path) !== task) return false;
        if (!result.success || !result.data) {
          store.setExpanded(path, false);
          if (result.error) notifyError(result.error);
          return false;
        }
        stale.delete(path);
        entries.set(path, result.data);
        if (expanded.value.has(path)) restoreExpanded(path);
        return true;
      })
      .finally(() => {
        if (pending.get(path) === task) pending.delete(path);
      });
    pending.set(path, task);
    return task;
  };

  function restoreExpanded(path: string) {
    for (const item of visible(path)) {
      if (item.type !== 'directory' || !expanded.value.has(item.path)) continue;
      if (cached(item.path)) restoreExpanded(item.path);
      else void ensureChildrenLoaded(item.path);
    }
  }

  const loadTree = async (path: string) => {
    request += 1;
    const id = request;
    const root = normalizePath(path);
    loading.value = currentDirPath.value !== root;
    try {
      const result = await read(root);
      if (disposed || id !== request) return;
      if (!result.success || !result.data) {
        if (currentDirPath.value && root !== currentDirPath.value) {
          if (result.error) notifyError(result.error);
          return;
        }
        failedRoot.value = { path: root, reason: result.failure ?? 'unavailable' };
        if (result.failure === 'missing' && store.currentPath === root) store.setCurrent(null);
        return;
      }
      failedRoot.value = null;
      pending.clear();
      stale.clear();
      if (root === currentDirPath.value) {
        for (const path of entries.keys()) {
          if (expanded.value.has(path)) stale.add(path);
          else entries.delete(path);
        }
      } else entries.clear();
      stale.delete(root);
      entries.set(root, result.data);
      currentDirPath.value = root;
      store.setCurrent(root);
      restoreExpanded(root);
    } finally {
      if (id === request) loading.value = false;
    }
  };

  const refreshParent = async (parent: string) => {
    const root = currentDirPath.value;
    if (!root || disposed) return;
    if (parent === root) return loadTree(root);
    if (!parent.startsWith(`${root.replace(/\/+$/, '')}/`)) return;
    store.upsertDirectory(parent, true);
    pending.delete(parent);
    stale.add(parent);
    await ensureChildrenLoaded(parent);
  };

  const toggleDirectory = async (path: string) => {
    const open = !expanded.value.has(path);
    store.upsertDirectory(path, open);
    if (open) {
      if (cached(path)) restoreExpanded(path);
      else await ensureChildrenLoaded(path);
    }
  };

  const revealFileInTree = async (file: string) => {
    const target = normalizePath(file);
    const id = request;
    let parent = currentDirPath.value;
    if (!parent || !target.startsWith(`${parent.replace(/\/+$/, '')}/`)) return false;
    while (id === request && !disposed) {
      const match: DirectoryNode | undefined = visible(parent).find((item) =>
        item.type === 'directory' ? target.startsWith(`${item.path}/`) : item.path === target,
      );
      if (!match) return false;
      if (match.type === 'file') return true;
      parent = match.path;
      store.upsertDirectory(parent, true);
      if (!(await ensureChildrenLoaded(parent))) return false;
    }
    return false;
  };

  watch(showHidden, (show) => {
    if (show && currentDirPath.value) restoreExpanded(currentDirPath.value);
  });
  return { nodes, currentDirPath, failedRoot, loading, loadTree, refreshParent, toggleDirectory, revealFileInTree };
}

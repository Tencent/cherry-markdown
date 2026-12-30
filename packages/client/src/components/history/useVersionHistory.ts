import { computed, ref, watch, onScopeDispose } from 'vue';
import { ask } from '@tauri-apps/plugin-dialog';
import { t } from '@/i18n';
import { DRAFT_KEY, listVersions, type VersionRecord } from '@/services/localVersions';
import { notifyError } from '@/utils/notifications';

interface HistoryOptions {
  visible: boolean;
  draftId?: string;
  savedAt?: number | null;
  filePath: string | null;
  removeHistory: (version: VersionRecord | null) => Promise<boolean>;
}

export function useVersionHistory(props: HistoryOptions) {
  // Unnamed documents share an IndexedDB key. Scope the list before picking neighbours.
  async function load(path: string | null, since?: number) {
    const rows = await listVersions(path ?? DRAFT_KEY, since);
    return path !== null ? rows : rows.filter((v) => !!props.draftId && v.draftId === props.draftId);
  }
  const versions = ref<VersionRecord[]>([]);
  const activeId = ref<string | null>(null);

  const loading = ref(false);

  const loadError = ref(false);
  const retry = ref(0);
  let session = 0;
  onScopeDispose(() => {
    session += 1;
  });
  watch(
    [() => props.visible, () => props.filePath, retry],
    async ([visible, path]) => {
      session += 1;
      const request = session;
      loadError.value = false;
      versions.value = [];
      activeId.value = null;
      loading.value = visible;
      if (!visible) return;
      try {
        const history = await load(path);
        if (request !== session) return;
        versions.value = history;
      } catch (error) {
        if (request === session) {
          loadError.value = true;
          notifyError(t('history.operationFailed', { error: String(error) }));
        }
      } finally {
        if (request === session) loading.value = false;
      }
    },
    { immediate: true },
  );
  // 只在浏览时间线时刷新，审阅中的目标保持不变。
  watch([() => props.savedAt, activeId], async ([, id], [, oldId]) => {
    if (!props.visible || id || loading.value) return;
    session += 1;
    const request = session;
    try {
      const since = oldId ? undefined : versions.value[0]?.createdAt;
      const rows = await load(props.filePath, since);
      if (request !== session) return;
      // 普通快照滚动覆盖后，旧条目可能排在多条 AI 修改之后。
      const updated = new Set(rows.map((row) => row.id));
      versions.value =
        since === undefined
          ? rows
          : [...rows, ...versions.value.filter((v) => v.createdAt < since && !updated.has(v.id))];
    } catch (error) {
      if (request === session) notifyError(t('history.operationFailed', { error: String(error) }));
    }
  });
  const index = computed(() => versions.value.findIndex((v) => v.id === activeId.value));
  const activeVersion = computed(() => versions.value[index.value] ?? null);
  const previousVersion = computed(() => (index.value < 0 ? null : (versions.value[index.value + 1] ?? null)));

  const deleteVersion = async (version: VersionRecord): Promise<void> => {
    const request = session;
    const { id } = version;
    try {
      if (!(await props.removeHistory(version)) || request !== session) return;
      versions.value = versions.value.filter((v) => v.id !== id);
      if (activeId.value === id) {
        activeId.value = null;
      }
    } catch (err) {
      if (request === session) notifyError(t('history.operationFailed', { error: String(err) }));
    }
  };
  // 使用原生确认框，避免部分 WebView 静默放行 window.confirm。
  const clearAll = async (): Promise<void> => {
    if (!props.filePath || !versions.value.length) return;
    const request = session;
    try {
      const confirmed = await ask(
        t('history.confirmClear', {
          count: versions.value.length,
        }),
        {
          title: t('history.clearTitle'),
          kind: 'warning',
          okLabel: t('history.clear'),
          cancelLabel: t('common.cancel'),
        },
      );
      if (!confirmed || request !== session) return;
      if (!(await props.removeHistory(null)) || request !== session) return;
      versions.value = [];
      activeId.value = null;
    } catch (err) {
      if (request === session) notifyError(t('history.operationFailed', { error: String(err) }));
    }
  };
  return {
    loadError,
    reload: () => (retry.value += 1),
    versions,
    loading,
    activeId,
    activeVersion,
    previousVersion,
    deleteVersion,
    clearAll,
  };
}

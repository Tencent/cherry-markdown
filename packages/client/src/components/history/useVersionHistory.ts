import { computed, ref, watch, onScopeDispose } from 'vue';
import { ask } from '@tauri-apps/plugin-dialog';
import { t } from '@/i18n';
import { DRAFT_KEY, listVersions, saveLatest, type VersionRecord } from '@/services/localVersions';
import { notifyError } from '@/utils/notifications';

interface HistoryOptions {
  visible: boolean;
  draftId?: string;
  savedAt?: number | null;
  filePath: string | null;
  removeHistory: (version: VersionRecord | null) => Promise<boolean>;
}

export function useVersionHistory(props: HistoryOptions) {
  const versions = ref<VersionRecord[]>([]);
  const activeId = ref<string | null>(null);

  const loading = ref(false);

  let session = 0;
  onScopeDispose(() => {
    session += 1;
  });
  watch(
    [() => props.visible, () => props.filePath],
    async ([visible, path]) => {
      session += 1;
      const request = session;
      if (!visible) return;
      versions.value = [];
      activeId.value = null;
      loading.value = true;
      try {
        const history = await listVersions(path ?? DRAFT_KEY);
        if (request !== session) return;
        versions.value = history;
      } catch (error) {
        if (request === session) notifyError(t('history.operationFailed', { error: String(error) }));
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
      const path = props.filePath ?? DRAFT_KEY;
      const since = oldId ? undefined : versions.value[0]?.createdAt;
      const rows = await listVersions(path, since);
      if (request === session)
        versions.value = since === undefined ? rows : [...rows, ...versions.value.filter((v) => v.createdAt < since)];
    } catch (error) {
      if (request === session) notifyError(t('history.operationFailed', { error: String(error) }));
    }
  });
  const activeVersion = computed<VersionRecord | null>(
    () => versions.value.find((v) => v.id === activeId.value) ?? null,
  );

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
  async function snapshot(content: string) {
    if (loading.value) return;
    session += 1;
    const request = session;
    loading.value = true;
    try {
      const path = props.filePath ?? DRAFT_KEY;
      await saveLatest(path, content, props.draftId, 'manual');
      const list = await listVersions(path);
      if (request === session) {
        versions.value = list;
      }
    } catch {
      if (request === session) notifyError(t('history.saveFailed'));
    } finally {
      if (request === session) loading.value = false;
    }
  }
  return { snapshot, versions, loading, activeId, activeVersion, deleteVersion, clearAll };
}

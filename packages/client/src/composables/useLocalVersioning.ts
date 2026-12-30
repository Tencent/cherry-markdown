import { onScopeDispose, ref, watch } from 'vue';
import { createSnapshotQueue, type SnapshotState } from '@/services/snapshotQueue';
import { notifyError } from '@/utils/notifications';
import { t } from '@/i18n';
import { stat } from '@tauri-apps/plugin-fs';
import { useFileStore, usePreferencesStore } from '@/store';
import { DRAFT_KEY, getLatest, hasAnyVersion, saveLatest, type LatestRecord } from '@/services/localVersions';

// 自定义协议的 WebView 不一定提供 randomUUID。
const createDraftId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');

export function useLocalVersioning() {
  const fileStore = useFileStore();
  const preferences = usePreferencesStore();
  const snapshotState = ref<SnapshotState>('idle');
  const currentKey = () => fileStore.currentFilePath ?? DRAFT_KEY;
  const lastAutoSavedAt = ref<number | null>(null);
  const hasVersion = ref(false);
  let query = 0;
  // 未命名文档共用存储键，按草稿 ID 区分。
  let draftId = createDraftId();

  const reportFailure = (error: unknown) => {
    console.warn('[localVersions] snapshot failed', error);
    notifyError(t('history.saveFailed'));
  };

  const queue = createSnapshotQueue(
    async (key, content) => {
      const timestamp = await saveLatest(key, content, key === DRAFT_KEY ? draftId : undefined);
      if (key !== currentKey()) return;
      query += 1;
      lastAutoSavedAt.value = timestamp;
      hasVersion.value = true;
    },
    reportFailure,
    preferences.snapshotDelayMs,
    (key, state) => {
      if (key === currentKey()) snapshotState.value = state;
    },
  );
  watch(() => preferences.snapshotDelayMs, queue.setDelay);

  const refreshHasVersion = async () => {
    query += 1;
    const id = query;
    const key = currentKey();
    const found = await hasAnyVersion(key).catch(() => false);
    if (id === query && key === currentKey()) hasVersion.value = found;
  };

  watch(
    currentKey,
    () => {
      snapshotState.value = 'idle';
      lastAutoSavedAt.value = null;
      hasVersion.value = false;
      void refreshHasVersion();
    },
    { immediate: true, flush: 'sync' },
  );

  const flushNow = async (): Promise<boolean> => {
    try {
      await queue.flushAll();
      return true;
    } catch (error) {
      reportFailure(error);
      return false;
    }
  };
  onScopeDispose(() => {
    void flushNow();
  });

  const checkNewerLocalVersion = async (filePath: string): Promise<(LatestRecord & { diskMtime: number }) | null> => {
    try {
      const latest = await getLatest(filePath);
      if (!latest) return null;
      let diskMtime = 0;
      try {
        const info = await stat(filePath);
        diskMtime = info.mtime ? new Date(info.mtime).getTime() : 0;
      } catch {
        diskMtime = 0;
      }
      return latest.updatedAt > diskMtime ? { ...latest, diskMtime } : null;
    } catch (err) {
      console.warn('[localVersions] checkNewerLocalVersion failed:', err);
      return null;
    }
  };

  return {
    get draftId() {
      return fileStore.currentFilePath ? undefined : draftId;
    },
    beginDraft: () => {
      draftId = createDraftId();
      snapshotState.value = 'idle';
      lastAutoSavedAt.value = null;
    },
    snapshotState,
    lastAutoSavedAt,
    hasVersion,
    refreshHasVersion,
    checkNewerLocalVersion,
    onContentChanged: (content: string) => queue.schedule(currentKey(), content),
    savedToDisk: (path: string | null, content: string) => queue.savedToDisk(path ?? DRAFT_KEY, content),
    flushNow,
  };
}

import { onScopeDispose, ref, watch } from 'vue';
import { createSnapshotQueue } from '../../services/snapshotQueue';
import { notifyError } from '../../utils/notifications';
import { t } from '../../i18n';
import { stat } from '@tauri-apps/plugin-fs';
import { useFileStore } from '../../store';
import { DRAFT_KEY, getLatest, hasAnyVersion, saveLatest, type LatestRecord } from '../../services/localVersions';

// 自定义协议的 WebView 不一定提供 randomUUID。
const createDraftId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');

export function useLocalVersioning() {
  const fileStore = useFileStore();
  const currentKey = () => fileStore.currentFilePath ?? DRAFT_KEY;
  const lastAutoSavedAt = ref<number | null>(null);
  const hasVersion = ref(false);
  let query = 0;
  // 不同的未命名文档共享历史列表，但不能互相覆盖同一时间段的快照。
  let draftId = createDraftId();

  const reportFailure = (error: unknown) => {
    console.warn('[localVersions] snapshot failed', error);
    notifyError(t('history.saveFailed'));
  };

  const queue = createSnapshotQueue(async (key, content) => {
    const timestamp = await saveLatest(key, content, key === DRAFT_KEY ? draftId : undefined);
    if (key !== currentKey()) return;
    query += 1;
    lastAutoSavedAt.value = timestamp;
    hasVersion.value = true;
  }, reportFailure);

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

  const checkNewerLocalVersion = async (filePath: string): Promise<LatestRecord | null> => {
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
      // 提示前还会比较磁盘正文，同一秒内的编辑也要参与恢复。
      if (latest.updatedAt > diskMtime) {
        return latest;
      }
      return null;
    } catch (err) {
      console.warn('[localVersions] checkNewerLocalVersion failed:', err);
      return null;
    }
  };

  return {
    beginDraft: () => {
      draftId = createDraftId();
      lastAutoSavedAt.value = null;
    },
    lastAutoSavedAt,
    hasVersion,
    refreshHasVersion,
    checkNewerLocalVersion,
    onContentChanged: (content: string) => queue.schedule(currentKey(), content),
    savedToDisk: (path: string | null, content: string) => queue.savedToDisk(path ?? DRAFT_KEY, content),
    flushNow,
  };
}

import { onScopeDispose, ref, watch } from 'vue';
import { createSnapshotQueue, type SnapshotState } from '@/services/snapshotQueue';
import { notifyError } from '@/utils/notifications';
import { t } from '@/i18n';
import { diskDigest, forgetUnsaved, rememberUnsaved, type Recovery } from '@/services/unsavedDocument';
import { stat } from '@tauri-apps/plugin-fs';
import { useFileStore } from '@/store';
import { DRAFT_KEY, getLatest, hasAnyVersion, saveLatest, type LatestRecord } from '@/services/localVersions';

// 自定义协议的 WebView 不一定提供 randomUUID。
const createDraftId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');

export function useLocalVersioning() {
  const fileStore = useFileStore();
  const snapshotState = ref<SnapshotState>('idle');
  const currentKey = () => fileStore.currentFilePath ?? DRAFT_KEY;
  const lastAutoSavedAt = ref<number | null>(null);
  const hasVersion = ref(false);
  let query = 0;
  // 未命名文档共用存储键，按草稿 ID 区分。
  let draftId = createDraftId();
  let baseline: Promise<string | undefined> | undefined;
  let pendingFile: Recovery | undefined;

  const reportFailure = (error: unknown) => {
    console.warn('[localVersions] snapshot failed', error);
    notifyError(t('history.saveFailed'));
  };

  const queue = createSnapshotQueue(
    async (key, content, model) => {
      const id = key === DRAFT_KEY ? draftId : undefined;
      const [timestamp, digest] = await Promise.all([saveLatest(key, content, id, undefined, model), baseline]);
      if (key !== currentKey()) return;
      rememberUnsaved({ path: fileStore.currentFilePath, draftId: id, updatedAt: timestamp, diskDigest: digest });
      if (fileStore.currentFilePath) fileStore.markSnapshot(key, timestamp);
      pendingFile = undefined;
      query += 1;
      lastAutoSavedAt.value = timestamp;
      hasVersion.value = true;
    },
    reportFailure,
    (key, state) => {
      if (key === currentKey()) snapshotState.value = state;
    },
  );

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

  const checkNewerLocalVersion = async (
    filePath: string,
  ): Promise<(LatestRecord & { diskMtime: number; conflict: boolean }) | null> => {
    try {
      const latest = await getLatest(filePath);
      const marked = fileStore.recentFiles.find((file) => file.path === filePath)?.unsavedAt;
      if (marked !== undefined && marked !== latest?.updatedAt) fileStore.markSnapshot(filePath);
      if (!latest) return null;
      let diskMtime = 0;
      try {
        const info = await stat(filePath);
        diskMtime = info.mtime ? new Date(info.mtime).getTime() : 0;
      } catch {
        diskMtime = 0;
      }
      // 未保存标记指向的快照即使比磁盘时间早，也应让用户选择。
      const pending = pendingFile?.updatedAt === latest.updatedAt ? pendingFile : undefined;
      if (!pending && marked !== latest.updatedAt && latest.updatedAt <= diskMtime) return null;
      return { ...latest, diskMtime, conflict: pending?.conflict ?? false };
    } catch (err) {
      console.warn('[localVersions] checkNewerLocalVersion failed:', err);
      return null;
    }
  };

  return {
    get draftId() {
      return fileStore.currentFilePath ? undefined : draftId;
    },
    beginDocument(disk: string | null, resume?: Recovery) {
      baseline = disk === null ? undefined : diskDigest(disk);
      pendingFile = disk === null ? undefined : resume;
      if (fileStore.currentFilePath && pendingFile)
        fileStore.markSnapshot(fileStore.currentFilePath, pendingFile.updatedAt);
      const draft = disk === null ? resume : undefined;
      if (disk === null) draftId = draft?.draftId ?? createDraftId();
      snapshotState.value = draft ? 'saved' : 'idle';
      lastAutoSavedAt.value = draft?.updatedAt ?? null;
      if (!resume) {
        try {
          forgetUnsaved();
        } catch (error) {
          reportFailure(error);
        }
      }
    },
    snapshotState,
    lastAutoSavedAt,
    hasVersion,
    refreshHasVersion,
    checkNewerLocalVersion,
    onContentChanged: (content: string, model?: string) => queue.schedule(currentKey(), content, model),
    savedToDisk: (path: string | null, content: string) => queue.savedToDisk(path ?? DRAFT_KEY, content),
    flushNow,
  };
}

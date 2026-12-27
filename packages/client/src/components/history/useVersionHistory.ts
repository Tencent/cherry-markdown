import { computed, ref, watch } from 'vue';
import { ask } from '@tauri-apps/plugin-dialog';
import { readTextFile } from '@tauri-apps/plugin-fs';
import { t } from '../../i18n';
import { DRAFT_KEY, listVersions, type VersionRecord } from '../../services/localVersions';
import { errorMessage } from '../../utils/errorMessage';
import { notifyError } from '../../utils/notifications';

interface HistoryOptions {
  visible: boolean;
  filePath: string | null;
  removeHistory: (version: VersionRecord | null) => Promise<boolean>;
}

export function useVersionHistory(props: HistoryOptions) {
  const versions = ref<VersionRecord[]>([]);
  const activeId = ref<string | null>(null);

  const loading = ref(false);

  // Diff 始终以本次打开时的磁盘内容为基准。
  const currentFileContent = ref('');
  const currentFileError = ref<string | null>(null);
  let session = 0;
  watch(
    [() => props.visible, () => props.filePath],
    async ([visible, path]) => {
      session += 1;
      const request = session;
      if (!visible) return;
      versions.value = [];
      activeId.value = null;
      currentFileContent.value = '';
      currentFileError.value = null;
      loading.value = true;
      try {
        const [history, disk] = await Promise.all([
          listVersions(path ?? DRAFT_KEY),
          path
            ? readTextFile(path).catch((error) => {
                if (request === session) currentFileError.value = errorMessage(error);
                return '';
              })
            : '',
        ]);
        if (request !== session) return;
        versions.value = history;
        activeId.value = history[0]?.id ?? null;
        currentFileContent.value = disk;
      } catch (error) {
        if (request === session) notifyError(t('history.operationFailed', { error: String(error) }));
      } finally {
        if (request === session) loading.value = false;
      }
    },
    { immediate: true },
  );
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
        activeId.value = versions.value[0]?.id ?? null;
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
  return { versions, loading, activeId, activeVersion, currentFileContent, currentFileError, deleteVersion, clearAll };
}

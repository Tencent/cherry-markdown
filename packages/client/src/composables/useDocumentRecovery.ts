import { onScopeDispose, watch } from 'vue';
import { t } from '@/i18n';
import { useFileStore } from '@/store';
import { dismissNotify, notifyAction, notifyWarning, notifyInfo } from '@/utils/notifications';
import type { ClientEditor } from './useEditorAdapter';
import type { useDocumentOperations } from './useDocumentOperations';
import type { useLocalVersioning } from './useLocalVersioning';

type DocumentOperations = ReturnType<typeof useDocumentOperations>;

export function useDocumentRecovery(
  editor: Pick<ClientEditor, 'run' | 'content' | 'getMarkdown'>,
  documentOperations: Pick<DocumentOperations, 'revision' | 'dirty' | 'applyVersion' | 'removeHistory'>,
  localVersioning: Pick<ReturnType<typeof useLocalVersioning>, 'checkNewerLocalVersion' | 'flushNow'>,
) {
  const fileStore = useFileStore();
  // 切换文件时关闭之前的恢复提示。
  let restoreToastId = -1;
  let disposed = false;
  const dismissRestore = () => {
    if (restoreToastId !== -1) dismissNotify(restoreToastId);
    restoreToastId = -1;
  };
  onScopeDispose(() => {
    disposed = true;
    dismissRestore();
  });

  // 简短格式化：MM/DD HH:mm
  const formatShort = (ts: number): string => {
    const d = new Date(ts);
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  /**
   * 本地版本较新或磁盘内容与上次编辑时不一致时，提示用户选择是否恢复。
   * 不阻塞界面。用户可以点击“应用本地版本”按钮进行恢复，或忽略。
   *
   * 若本地版本内容与磁盘当前内容完全一致，则跳过提示（内容无差异，恢复无意义）。
   */
  const maybePromptRestore = async (filePath: string): Promise<void> => {
    try {
      if (documentOperations.dirty.value) return;
      const revision = documentOperations.revision.value;
      const newer = await localVersioning.checkNewerLocalVersion(filePath);
      if (
        disposed ||
        !newer ||
        revision !== documentOperations.revision.value ||
        filePath !== fileStore.currentFilePath
      )
        return;
      // 编辑器会话保留刚载入的原始 Markdown，无需为恢复提示再次读盘。
      if (documentOperations.dirty.value) return;
      if (editor.content.value === newer.content) {
        fileStore.markSnapshot(filePath);
        return;
      }
      const { diskMtime } = newer;
      const localLabel = formatShort(newer.updatedAt);
      const diskLabel = diskMtime ? formatShort(diskMtime) : '-';
      const versionContent = newer.content;

      // 弹新提示前先关闭上一个未消失的提示，避免叠加
      dismissRestore();
      restoreToastId = notifyAction(
        t(newer.conflict ? 'recovery.conflict' : 'recovery.newer', {
          local: localLabel,
          disk: diskLabel,
        }),
        {
          label: t('recovery.apply'),
          onClick: () => {
            restoreToastId = -1;
            // 若切换到其他文件后再点，则不做覆盖，避免误伤
            if (fileStore.currentFilePath !== filePath) {
              notifyWarning(t('recovery.changed'));
              return;
            }
            void documentOperations.applyVersion(versionContent, revision).then((applied) => {
              if (applied) notifyInfo(t('recovery.applied'));
            });
          },
        },
        {
          type: 'warning',
          duration: 10000,
        },
      );
    } catch (err) {
      console.warn('[App] maybePromptRestore failed:', err);
    }
  };
  // 切换文件时，立即关闭上一份文件残留的“发现更新的本地版本”提示。
  // 若新文件也存在更新的本地版本，maybePromptRestore 会再弹一个新 toast。
  watch(
    () => fileStore.currentFilePath,
    () => {
      dismissRestore();
    },
  );

  return { maybePromptRestore };
}

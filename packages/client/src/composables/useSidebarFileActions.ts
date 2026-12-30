import { inject, provide, type InjectionKey } from 'vue';
import { errorMessage } from '@/utils/errorMessage';
import { useFileStore } from '@/store';
import { revealFile } from '@/services/revealFile';
import { useContextMenu } from './useContextMenu';
import { notifyError, notifyInfo, notifySuccess } from '@/utils/notifications';
import { t } from '@/i18n';

type OpenFile = (path?: string, bumpRecent?: boolean) => Promise<void>;
type SaveFile = (path: string, saveAs: boolean) => void;
const actionsKey: InjectionKey<{ openFile: OpenFile; saveFile: SaveFile }> = Symbol('sidebarFiles');

export function provideSidebarFiles(openFile: OpenFile, saveFile: SaveFile) {
  provide(actionsKey, { openFile, saveFile });
}

export function useSidebarFileActions() {
  const fileStore = useFileStore();
  const { openFile, saveFile } = inject(actionsKey)!;

  // 从最近文件中移除
  const removeFromRecent = (filePath: string): void => {
    try {
      fileStore.removeRecentFile(filePath);
      notifySuccess(t('file.removed'));
    } catch (error) {
      notifyError(`${t('file.removeFailed')}: ${errorMessage(error, t('file.unknownError'))}`);
    }
  };

  // 复制文件路径
  const copyFilePath = async (filePath: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(filePath);
      notifyInfo(t('file.pathCopied'));
      hideContextMenu();
    } catch (error) {
      notifyError(`${t('file.copyFailed')}: ${errorMessage(error, t('file.unknownError'))}`);
    }
  };

  // 在资源管理器中打开文件
  const openInExplorer = async (filePath: string) => {
    await revealFile(filePath);
    hideContextMenu();
  };

  const { contextMenu, showContextMenu, hideContextMenu } = useContextMenu();

  const saveFromMenu = (path: string, saveAs: boolean) => {
    hideContextMenu();
    saveFile(path, saveAs);
  };

  return {
    contextMenu,
    openFile,
    saveFromMenu,
    removeFromRecent,
    copyFilePath,
    openInExplorer,
    showContextMenu,
    hideContextMenu,
  };
}

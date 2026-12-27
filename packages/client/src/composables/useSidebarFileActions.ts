import { inject, provide, type InjectionKey } from 'vue';
import { errorMessage } from '../utils/errorMessage';
import { useFileStore } from '../store';
import { revealFile } from '../services/revealFile';
import { useContextMenu } from './useContextMenu';
import { notifyError, notifyInfo, notifySuccess } from '../utils/notifications';
import { t } from '../i18n';

type OpenFile = (path?: string, bumpRecent?: boolean) => Promise<void>;
const openFileKey: InjectionKey<OpenFile> = Symbol('openFile');

export function provideOpenFile(open: OpenFile) {
  provide(openFileKey, open);
}

export function useSidebarFileActions() {
  const fileStore = useFileStore();
  const openFile = inject(openFileKey)!;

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

  return { contextMenu, openFile, removeFromRecent, copyFilePath, openInExplorer, showContextMenu, hideContextMenu };
}

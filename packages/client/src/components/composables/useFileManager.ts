import type { FileInfo, DirectoryNode } from '../types';
import { useFileStore } from '../../store';
import type { OpenFileFromSidebarDetail } from './useAppEvents';
import { revealFile } from '../../services/revealFile';
import { useContextMenu } from './useContextMenu';
import { WINDOW_EVENTS } from '../../constants/events';
import { notifyError, notifyInfo, notifySuccess } from '../../utils/notifications';
import { t } from '../../i18n';

export function useFileManager() {
  const fileStore = useFileStore();
  const openFile = (filePath?: string, bumpRecent = true) => {
    window.dispatchEvent(
      new CustomEvent<OpenFileFromSidebarDetail>(WINDOW_EVENTS.OPEN_FILE_FROM_SIDEBAR, {
        detail: { filePath, bumpRecent },
      }),
    );
  };

  // 从最近文件中移除
  const removeFromRecent = (filePath: string): void => {
    try {
      fileStore.removeRecentFile(filePath);
      notifySuccess(t('file.removed'));
    } catch (error) {
      notifyError(`${t('file.removeFailed')}: ${error instanceof Error ? error.message : t('file.unknownError')}`);
    }
  };

  // 复制文件路径
  const copyFilePath = async (filePath: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(filePath);
      notifyInfo(t('file.pathCopied'));
      hideContextMenu();
    } catch (error) {
      notifyError(`${t('file.copyFailed')}: ${error instanceof Error ? error.message : t('file.unknownError')}`);
    }
  };

  // 在资源管理器中打开文件
  const openInExplorer = async (filePath: string) => {
    await revealFile(filePath);
    hideContextMenu();
  };

  // 显示右键菜单
  const mapToFileInfo = (file: FileInfo | DirectoryNode): FileInfo => ({
    path: file.path,
    name: file.name,
    lastAccessed: 'lastAccessed' in file && file.lastAccessed ? file.lastAccessed : Date.now(),
    size: 'size' in file ? file.size : undefined,
    type: 'type' in file ? file.type : undefined,
  });

  const { contextMenu, showContextMenu, hideContextMenu } = useContextMenu(mapToFileInfo);

  return { contextMenu, openFile, removeFromRecent, copyFilePath, openInExplorer, showContextMenu, hideContextMenu };
}

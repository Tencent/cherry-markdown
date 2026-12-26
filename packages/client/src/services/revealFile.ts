import { openPath, revealItemInDir } from '@tauri-apps/plugin-opener';
import { notifyError, notifyInfo } from '../utils/notifications';
import { t } from '../i18n';

export const revealFile = async (path: string): Promise<void> => {
  if (!path) return;
  try {
    try {
      await revealItemInDir(path);
      return;
    } catch {
      // fallback: open containing directory
    }
    const directoryPath = path.replace(/\\/g, '/').replace(/\/[^/]*$/, '');
    await openPath(directoryPath);
  } catch (error) {
    notifyError(`${t('file.revealFailed')}: ${error instanceof Error ? error.message : t('file.unknownError')}`);
    try {
      await navigator.clipboard.writeText(path);
      notifyInfo(`${t('file.revealFallback')}: ${path}`);
    } catch (clipboardError) {
      notifyError(
        `${t('file.copyFailed')}: ${clipboardError instanceof Error ? clipboardError.message : t('file.unknownError')}`,
      );
    }
  }
};

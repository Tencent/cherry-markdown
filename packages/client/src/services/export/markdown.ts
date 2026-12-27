import { writeTextFile } from '@tauri-apps/plugin-fs';
import { notifySuccess } from '../../utils/notifications';
import { t } from '../../i18n';
import { askSavePath } from './shared';

export const exportMarkdown = async (markdown: string, fileName: string): Promise<void> => {
  const path = await askSavePath(fileName, 'md', 'Markdown');
  if (!path) return;
  await writeTextFile(path, markdown);
  notifySuccess(t('export.markdown', { path }));
};

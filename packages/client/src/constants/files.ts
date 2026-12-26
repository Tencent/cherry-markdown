import { t } from '../i18n';

export const SUPPORTED_FILE_EXTENSIONS = ['md', 'markdown', 'text', 'txt'];
export const MAX_RECENT_FILES = 50;
export const MAX_DIRECTORY_DEPTH = 8;
export const getDefaultFileContent = (): string => t('# 新文档\n\n开始编写你的内容...');

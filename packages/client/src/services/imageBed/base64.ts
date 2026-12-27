import { t } from '../../i18n';

export const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error(t('file.readFailed')));
    reader.readAsDataURL(file);
  });

/** Default fallback: read as base64 data URL (identical to Cherry's default). */
export const uploadAsBase64 = async (file: File): Promise<string> => {
  try {
    return await fileToBase64(file);
  } catch (error) {
    console.error('[imageBed] base64 读取失败:', error);
    return '';
  }
};

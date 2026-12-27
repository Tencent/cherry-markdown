import { t } from '../../i18n';
import { fileToBase64, uploadAsBase64 } from './base64';

/** PicGo Server: POST { list: [base64DataUrl] } to endpoint, expect { success, result: [url] }. */
export const uploadViaPicgo = async (file: File, endpoint: string): Promise<string> => {
  try {
    const dataUrl = await fileToBase64(file);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ list: [dataUrl] }),
    });
    if (!res.ok) throw new Error(t('upload.picgoStatus', { status: res.status }));
    const data = (await res.json()) as { success?: boolean; result?: unknown[]; msg?: string };
    if (!data.success || !Array.isArray(data.result) || typeof data.result[0] !== 'string') {
      throw new Error(data.msg || t('upload.picgoInvalid'));
    }
    return data.result[0];
  } catch (error) {
    console.error('[imageBed] PicGo 上传失败，降级 base64:', error);
    return uploadAsBase64(file);
  }
};

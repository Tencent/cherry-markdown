import { t } from '../../i18n';
import type { ImageBedState } from '../../store';
import { uploadAsBase64 } from './base64';

/** Extract a nested value from an object by dot-path, e.g. "data.url" or "result.0.url". */
const pickByPath = (obj: unknown, path: string): unknown => {
  if (!obj || !path) return undefined;
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined) return undefined;
    if (Array.isArray(acc) && /^\d+$/.test(key)) {
      return acc[Number(key)];
    }
    if (typeof acc === 'object') {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
};

/** Custom uploader: multipart/form-data POST, extract URL via responseUrlPath. */
export const uploadViaCustom = async (file: File, config: ImageBedState['custom']): Promise<string> => {
  try {
    if (!config.url.trim()) throw new Error(t('upload.missingUrl'));
    const form = new FormData();
    form.append(config.fieldName || 'file', file);

    const headers: Record<string, string> = {};
    config.headers.forEach((h) => {
      const k = h.key.trim();
      // browser will refuse to set Content-Type for FormData; skip any user-provided Content-Type
      if (k && k.toLowerCase() !== 'content-type') {
        headers[k] = h.value;
      }
    });

    const res = await fetch(config.url, { method: 'POST', headers, body: form });
    if (!res.ok) throw new Error(t('upload.httpError', { status: res.status }));

    const contentType = res.headers.get('content-type') || '';
    let url: unknown = '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      url = pickByPath(data, config.responseUrlPath || 'url');
    } else {
      // plain text response
      url = (await res.text()).trim();
    }
    if (typeof url !== 'string' || !url) {
      throw new Error(t('upload.missingField', { path: config.responseUrlPath }));
    }
    return url;
  } catch (error) {
    console.error('[imageBed] 自定义图床上传失败，降级 base64:', error);
    return uploadAsBase64(file);
  }
};

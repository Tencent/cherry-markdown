import { t } from '../../i18n';
import type { ImageBedState } from '../../store';

/** Test connectivity for the given provider; returns { ok, message } */
export async function testImageBedConnection(
  provider: 'picgo' | 'custom',
  state: ImageBedState,
  signal?: AbortSignal,
): Promise<{ ok: boolean; message: string }> {
  try {
    if (provider === 'picgo') {
      // 1x1 transparent PNG
      const tinyPng =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
      const res = await fetch(state.picgo.url, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ list: [tinyPng] }),
      });
      if (!res.ok) return { ok: false, message: t('upload.connectionStatus', { status: res.status }) };
      const data = (await res.json()) as { success?: boolean; msg?: string; result?: unknown[] };
      if (data.success && Array.isArray(data.result) && data.result[0]) {
        return { ok: true, message: t('upload.connected', { url: String(data.result[0]) }) };
      }
      return { ok: false, message: data.msg || t('upload.invalid') };
    }

    if (!state.custom.url.trim()) return { ok: false, message: t('upload.enterUrl') };
    // We do a HEAD to at least verify DNS/URL reachability; many servers reject HEAD though.
    const res = await fetch(state.custom.url, { method: 'HEAD', signal }).catch(() => null);
    if (!res) return { ok: false, message: t('upload.unreachable') };
    return { ok: true, message: t('upload.reachable', { status: res.status }) };
  } catch (error) {
    return { ok: false, message: t('upload.connectionError', { message: (error as Error).message }) };
  }
}

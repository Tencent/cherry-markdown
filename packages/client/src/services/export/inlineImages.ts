import { t } from '../../i18n';

/**
 * 把 Blob 读成 data URL（base64），用于替换跨域 <img> 的 src。
 */
const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error(t('export.readFailed')));
    reader.readAsDataURL(blob);
  });

/**
 * 用 <img> 加载图片，然后画到 canvas 上转成 data URL。
 * 前提：图片必须能通过 CORS，否则 canvas 会被 taint，toDataURL 也会抛。
 * 作为 fetch 失败后的兜底 —— 有些服务器不支持 fetch 的 CORS 预检，
 * 但对 <img crossorigin="anonymous"> 的直接请求会返回 Access-Control-Allow-Origin。
 */
const imgToDataUrlViaCanvas = (src: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error(t('export.contextFailed')));
          return;
        }
        ctx.drawImage(img, 0, 0);
        // 若图片跨域且服务器没返回 CORS 头，这里会抛 SecurityError
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    };
    img.onerror = () => reject(new Error(t('export.imageFailed', { src })));
    img.src = src;
  });

/**
 * 把单张图片抓成 data URL，按可靠性从高到低尝试多种策略：
 *
 *   ① fetch(mode:'cors')  —— 服务器支持 CORS 时最快，能保留原始 MIME
 *   ② fetch(mode:'no-cors') —— 对方不支持 CORS 预检时的兜底（能拿 blob 但 type 可能为空）
 *   ③ <img crossorigin> + canvas.toDataURL —— 部分服务器只对 <img> 的 CORS 请求友好
 *
 * 说明：
 * - GitHub 用户附件（github.com/user-attachments/...）会 302 到 objects.githubusercontent.com，
 *   两跳都不带 Access-Control-Allow-Origin，所以 ① 大概率失败；
 * - ② 拿到的是 opaque response，某些浏览器 blob() 结果可用、type 为空，转成 dataURL 后仍能被 <img> 加载；
 * - ③ 兜底能覆盖对 <img crossorigin> 友好但对 fetch CORS 不友好的极少数场景；
 * - 三条都不行时保留原 src，让 html2canvas 用 useCORS 二次尝试（大概率仍失败但至少不阻断）。
 */
const fetchImageAsDataUrl = async (src: string): Promise<string | null> => {
  // ① 标准 CORS fetch
  try {
    const resp = await fetch(src, { mode: 'cors', credentials: 'omit' });
    if (resp.ok) {
      const blob = await resp.blob();
      if (blob.size > 0) return await blobToDataUrl(blob);
    }
  } catch {
    // 静默降级
  }

  // ② no-cors fetch：拿到 opaque response，body 不可读但某些浏览器仍能 .blob()
  try {
    const resp = await fetch(src, { mode: 'no-cors', credentials: 'omit' });
    const blob = await resp.blob();
    // opaque response 的 type 常为 ''、size 可能为 0；size>0 时可用
    if (blob.size > 0) {
      const dataUrl = await blobToDataUrl(blob);
      // 若原 blob type 为空，dataUrl 会是 "data:application/octet-stream;base64,..."
      // 浏览器一般能自动嗅探，但为了 html2canvas 稳妥，改写 mime 为通用图片类型
      if (dataUrl.startsWith('data:application/octet-stream') || dataUrl.startsWith('data:;')) {
        return dataUrl.replace(/^data:[^;]*/, 'data:image/png');
      }
      return dataUrl;
    }
  } catch {
    // 静默降级
  }

  // ③ <img crossorigin> + canvas 兜底
  try {
    return await imgToDataUrlViaCanvas(src);
  } catch {
    return null;
  }
};

/**
 * 把 clone 内所有 <img> 的远程/asset 图片抓成 data URL，塞回 src。
 * 这样 html2canvas 绘制时全部走 same-origin 的 data URI，不会污染 canvas，
 * 后续 toBlob 才能成功。
 *
 * 注意：
 * - 已是 data:/blob: 协议的 <img> 直接跳过；
 * - 抓取失败的图片保留原 src，让 html2canvas 走 useCORS 兜底（大不了留白但不会中断整个导出）。
 */
export const inlineImagesAsDataURL = async (root: HTMLElement): Promise<void> => {
  const imgs = Array.from(root.querySelectorAll<HTMLImageElement>('img'));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src) return;
      if (src.startsWith('data:') || src.startsWith('blob:')) return;
      const dataUrl = await fetchImageAsDataUrl(src);
      if (dataUrl) {
        img.setAttribute('src', dataUrl);
        // 移除 crossorigin，避免 html2canvas 再次以 cors 模式加载 data URL 反而报错
        img.removeAttribute('crossorigin');
      }
      // 抓取失败则保留原 src，html2canvas 侧走 useCORS 兜底
    }),
  );
};

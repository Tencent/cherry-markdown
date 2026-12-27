import { t } from '../../i18n';
import { getCurrentProvider, uploadImageFile } from '../../services/imageBed/upload';

/**
 * Cherry file upload callback signature: (file, cb) => void.
 * cb receives the final URL string.
 */
type CherryFileUploadCallback = (
  url: string,
  params?: {
    name?: string;
    poster?: string;
    isBorder?: boolean;
    isShadow?: boolean;
    isRadius?: boolean;
    width?: string;
    height?: string;
  },
) => void;

/**
 * Returns a Cherry-compatible fileUpload callback that dispatches to the currently
 * selected image bed provider on every invocation (so it stays live with settings changes).
 */
export function createImageBedFileUpload(): (file: File, cb: CherryFileUploadCallback) => void {
  return (file, cb) => {
    void uploadImageFile(file).then((url) => {
      cb(url, {
        name: file.name.replace(/\.[^.]+$/, ''),
        width: '30%',
        isBorder: true,
        isShadow: true,
        isRadius: true,
      });
    });
  };
}

/**
 * Type for the async callback Cherry passes as the 3rd arg of onPaste,
 * used to replace a `<<placeholder>>` syntax sugar with real markdown.
 */
type CherryPasteAsyncCallback = (payload: { html?: string; htmlText?: string; mdText: string }) => void;

/**
 * Extract image files from a DataTransfer clipboard, in the order they appear.
 */
function extractImageFiles(clipboardData: DataTransfer | null): File[] {
  if (!clipboardData) return [];
  const files: File[] = [];
  // 1) items 遍历，兼容截屏（图片直接来自 clipboard，不在 files 里）
  const { items } = clipboardData;
  if (items) {
    for (const item of Array.from(items)) {
      if (item.kind === 'file' && /^image\//i.test(item.type)) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
  }
  // 2) 如果 items 没拿到，再退回 files（拖拽/复制文件资源管理器中的图片）
  if (files.length === 0 && clipboardData.files && clipboardData.files.length > 0) {
    for (const f of Array.from(clipboardData.files)) {
      if (/^image\//i.test(f.type)) files.push(f);
    }
  }
  return files;
}

/**
 * Escape special chars in image alt text.
 */
function escapeAlt(name: string): string {
  return name.replace(/[[\]\\]/g, '\\$&');
}

/**
 * Build the final markdown snippet from uploaded image URLs.
 */
function buildImageMarkdown(items: Array<{ name: string; url: string }>): string {
  return items
    .filter((it) => !!it.url)
    .map((it) => `![${escapeAlt(it.name)} #B #S #R #30%](${it.url})`)
    .join('\n');
}

/**
 * Creates a Cherry-compatible onPaste callback that:
 *  - Returns a `<<正在上传图片...>>` syntax sugar placeholder synchronously when the
 *    clipboard contains images (and no meaningful text) AND an image bed is configured;
 *  - Then asynchronously uploads all images and replaces the placeholder via the
 *    async callback provided by Cherry.
 *
 * Behavior:
 *  - If clipboard has plain text alongside images: skip (return undefined) → let
 *    Cherry handle the paste normally (users typically want the text in that case).
 *  - If image bed provider is 'none': skip → Cherry default (base64 inline).
 */
export function createImageBedOnPaste(): (
  clipboardData: DataTransfer | null,
  cherry: unknown,
  asyncCallback?: CherryPasteAsyncCallback,
) => string | undefined {
  return (clipboardData, _cherry, asyncCallback) => {
    if (!clipboardData) return undefined;

    // 若同时有非空文本，交给 cherry 默认处理（用户显然是想粘文字）
    const plainText = clipboardData.getData('text/plain') || '';
    if (plainText.trim().length > 0) return undefined;

    const images = extractImageFiles(clipboardData);
    if (images.length === 0) return undefined;

    // 未配置图床（none）时，走 Cherry 默认逻辑（默认会转 base64 内联）
    const provider = getCurrentProvider();
    if (provider === 'none') return undefined;

    // 无 asyncCallback 说明是旧调用签名，不做异步替换，直接放行
    if (typeof asyncCallback !== 'function') return undefined;

    const isBatch = images.length > 1;
    const placeholder = isBatch ? t('upload.progressMany', { count: images.length }) : t('upload.progress');

    // 并行上传所有图片，全部完成后一次性替换占位
    Promise.all(
      images.map(async (file, idx) => {
        const url = await uploadImageFile(file);
        const rawName = (file.name || `image-${idx + 1}`).replace(/\.[^.]+$/, '');
        return { name: rawName || `image-${idx + 1}`, url };
      }),
    )
      .then((results) => {
        const mdText = buildImageMarkdown(results);
        // 即便部分失败（url 为空）也要替换掉占位，避免占位残留
        asyncCallback({
          mdText: mdText || t('upload.failed'),
        });
      })
      .catch((error) => {
        console.error('[imageBed] 粘贴图片上传失败:', error);
        asyncCallback({ mdText: t('upload.error', { message: (error as Error).message }) });
      });

    return placeholder;
  };
}

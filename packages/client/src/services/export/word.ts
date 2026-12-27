import { writeFile } from '@tauri-apps/plugin-fs';
import { errorMessage } from '../../utils/errorMessage';
import { dismissNotify, notifyError, notifyInfo, notifyLoading, notifySuccess } from '../../utils/notifications';
import { t } from '../../i18n';
import { askSavePath, type CherryLikeInstance } from './shared';
import { buildFullHtmlDocument } from './html';
import { inlineImagesAsDataURL } from './inlineImages';

/**
 * 通过 document.execCommand('copy') + copy 事件劫持写富文本到剪贴板。
 * 这是老 API，但在 Tauri WebView 里比 navigator.clipboard.write 可靠得多：
 *   - 不受「页面必须 focused」限制（execCommand 是同步 API）
 *   - 不依赖 tauri-plugin-clipboard-manager 权限
 *   - Chromium/WebKit 全支持
 *
 * 关键：在 copy 事件内 setData('text/html', ...) + preventDefault()，
 * 浏览器会把 text/html 写入系统剪贴板，Word 粘贴时会识别为富文本。
 * 同时写一份 text/plain 兜底，避免某些应用只识别纯文本。
 */
const copyHtmlViaExecCommand = (html: string): boolean => {
  // 用一个隐藏的 contenteditable 元素承载 selection，
  // 触发 copy 事件时才有有效的选区可以复制。
  const container = document.createElement('div');
  container.setAttribute('contenteditable', 'true');
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.opacity = '0';
  container.style.pointerEvents = 'none';
  container.innerHTML = html;
  document.body.appendChild(container);

  const selection = window.getSelection();
  const savedRanges: Range[] = [];
  if (selection) {
    for (let i = 0; i < selection.rangeCount; i += 1) savedRanges.push(selection.getRangeAt(i));
    selection.removeAllRanges();
    const range = document.createRange();
    range.selectNodeContents(container);
    selection.addRange(range);
  }

  // 临时监听 copy 事件，把 HTML 写入 clipboardData
  const onCopy = (event: ClipboardEvent) => {
    if (event.clipboardData) {
      event.clipboardData.setData('text/html', html);
      event.clipboardData.setData('text/plain', container.innerText);
      event.preventDefault();
    }
  };
  document.addEventListener('copy', onCopy, true);

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }

  document.removeEventListener('copy', onCopy, true);
  // 还原原有选区
  if (selection) {
    selection.removeAllRanges();
    savedRanges.forEach((r) => selection.addRange(r));
  }
  container.remove();
  return ok;
};

/**
 * 通过剪贴板方式复制富文本 HTML —— 作为 .docx 落盘失败时的兜底路径。
 * 按优先级降级：
 *   1. navigator.clipboard.write([ClipboardItem])：新 API，对权限/焦点敏感
 *   2. document.execCommand('copy') + copy 事件劫持：老 API，Tauri WebView 里最稳
 *   3. navigator.clipboard.writeText：兜底纯文本
 */
const copyWordHtmlToClipboard = async (html: string): Promise<boolean> => {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      const htmlBlob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([html], { type: 'text/plain' });
      const item = new ClipboardItem({ 'text/html': htmlBlob, 'text/plain': textBlob });
      await navigator.clipboard.write([item]);
      return true;
    } catch (error) {
      console.warn('[exportWord] clipboard.write failed, fallback to execCommand', error);
    }
  }
  if (copyHtmlViaExecCommand(html)) return true;
  try {
    await navigator.clipboard.writeText(html);
    return true;
  } catch {
    return false;
  }
};

/** 把 asBlob 返回的产物（浏览器 Blob 或 Node Buffer）统一转成 Uint8Array，方便 fs.writeFile 落盘。 */
const docxResultToUint8Array = async (result: unknown): Promise<Uint8Array> => {
  if (typeof Blob !== 'undefined' && result instanceof Blob) {
    return new Uint8Array(await result.arrayBuffer());
  }
  if (result instanceof Uint8Array) return result;
  if (result instanceof ArrayBuffer) return new Uint8Array(result);
  // Node Buffer：runtime 是浏览器 (Vite + Tauri WebView) 不会走到这里，
  // 但 asBlob 声明返回类型是 Blob | Buffer，为类型收敛还是覆盖一下。
  if (result && typeof (result as { buffer?: ArrayBufferLike }).buffer === 'object') {
    const b = result as { buffer: ArrayBufferLike; byteOffset?: number; byteLength?: number };
    return new Uint8Array(b.buffer, b.byteOffset ?? 0, b.byteLength);
  }
  throw new Error(t('export.invalidBlob'));
};

/**
 * Word 导出：方案 B2 - html-docx-js-typescript.asBlob
 *
 * 流程：
 *   1. 克隆 previewer HTML 到临时容器，把跨域图片抓成 data URL
 *      （Word 加载远程图会走系统代理/防火墙，data URL 最稳）
 *   2. buildFullHtmlDocument 生成带完整 <style> 的独立 HTML
 *   3. askSavePath → asBlob(html) → fs.writeFile 落盘
 *
 * 兜底：
 * - 用户取消：直接 return（不再骚扰用户）
 * - asBlob 抛错：退回剪贴板方案（老流程），并提示错误原因
 */
export const exportWord = async (cherry: CherryLikeInstance, fileName: string): Promise<void> => {
  const rawHtml = cherry.previewer.getValue();
  const previewDom = cherry.previewer.getDomContainer();

  // 克隆一份 HTML 片段，用来把跨域图片抓成 data URL
  const temp = document.createElement('div');
  temp.innerHTML = rawHtml;
  try {
    await inlineImagesAsDataURL(temp);
  } catch {
    // 图片抓取失败不阻断整体流程；未抓到的图会在 Word 里显示占位
  }
  // 生成"自包含"的完整 HTML（含 <style>，让 Word 侧尽量还原 Cherry 预览观感）
  const fullHtml = buildFullHtmlDocument(temp.innerHTML, fileName, previewDom);

  const path = await askSavePath(fileName, 'docx', 'Word Document');
  if (!path) return;

  // asBlob 内部要把整份 HTML 打包成 MHT + zip，大文档 1~5s；
  // 首次调用还需动态 import jszip（~100KB），加 loading 提示。
  const loadingId = notifyLoading(t('export.generatingWord'));
  try {
    // 动态 import 减小首屏体积；html-docx-js-typescript 纯浏览器实现，Vite 直接可用
    const { asBlob } = await import('html-docx-js-typescript');
    const result = await asBlob(fullHtml, {
      orientation: 'portrait',
      margins: { top: 1440, right: 1440, bottom: 1440, left: 1440 }, // twips，1 inch
    });
    const bytes = await docxResultToUint8Array(result);
    await writeFile(path, bytes);
    notifySuccess(t('export.word', { path }));
  } catch (error) {
    const message = errorMessage(error);
    console.warn('[exportWord] asBlob failed, fallback to clipboard', error);
    const ok = await copyWordHtmlToClipboard(rawHtml);
    if (ok) {
      notifyInfo(t('export.clipboardFallback', { message }));
    } else {
      notifyError(t('export.wordFailed', { message }));
    }
  } finally {
    dismissNotify(loadingId);
  }
};

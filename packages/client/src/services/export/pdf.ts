import { notifyError } from '../../utils/notifications';
import { t } from '../../i18n';
import { clonePreview, type CherryLikeInstance } from './shared';

/**
 * PDF：Tauri 使用系统 WebView（Windows=WebView2、macOS=WKWebView），
 * 二者都支持 window.print()，会弹出原生打印对话框，用户可选择「Microsoft Print to PDF」
 * 或「另存为 PDF」。因此这里直接复用主包 exportPDF 的实现思路，不做落盘。
 */
export const exportPdf = (cherry: CherryLikeInstance, fileName: string): void => {
  const previewDom = cherry.previewer.getDomContainer();
  if (!previewDom) {
    notifyError(t('export.printUnavailable'));
    return;
  }

  const oldTitle = document.title;
  document.title = fileName;

  const clone = clonePreview(previewDom);
  clone.style.width = '100%';
  clone.style.height = 'auto';
  clone.style.maxHeight = 'none';

  const mmls = clone.querySelectorAll('mjx-assistive-mml');
  mmls.forEach((el) => {
    if (el instanceof HTMLElement) el.style.setProperty('visibility', 'hidden');
  });

  const wrapper = document.createElement('div');
  wrapper.className = 'cherry-export-wrapper';
  const cherryInstance = previewDom.closest('.cherry');
  if (cherryInstance) {
    wrapper.className = `${wrapper.className} ${cherryInstance.className}`;
  }
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  const bodyOverflow = document.body.style.overflow;
  document.body.style.overflow = 'visible';

  // 开启打印专用样式（主包 CSS 里 cherry-export-only 类下会隐藏非导出内容）
  const htmlEl = document.documentElement;
  const hadExportOnly = htmlEl.classList.contains('cherry-export-only');
  if (!hadExportOnly) htmlEl.classList.add('cherry-export-only');

  // ── 去掉打印 PDF 的页眉/页脚 ──
  // 系统打印对话框默认会在页边加页眉（标题、URL、日期）和页脚（页码），
  // 前端唯一能主动控制的手段就是 @page { margin: 0 } —— 把纸张边距压到 0，
  // 浏览器就没有位置渲染页眉页脚，最终 PDF 里也就看不见。
  // 内容紧贴纸边不美观，用 .cherry-export-wrapper 的内边距代替原本的页边距。
  const printStyle = document.createElement('style');
  printStyle.id = 'cherry-print-page-style';
  printStyle.textContent = `
    @media print {
      @page { margin: 0; size: auto; }
      html, body { margin: 0 !important; padding: 0 !important; }
      .cherry-export-wrapper { padding: 12mm 14mm !important; box-sizing: border-box; }
    }
  `;
  document.head.appendChild(printStyle);

  try {
    window.print();
  } finally {
    wrapper.remove();
    document.body.style.overflow = bodyOverflow;
    if (!hadExportOnly) htmlEl.classList.remove('cherry-export-only');
    printStyle.remove();
    document.title = oldTitle;
  }
};

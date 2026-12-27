import { writeTextFile } from '@tauri-apps/plugin-fs';
import { dismissNotify, notifyLoading, notifySuccess } from '../../utils/notifications';
import { t } from '../../i18n';
import { askSavePath, type CherryLikeInstance } from './shared';

/**
 * 收集当前文档里所有 <style>/<link rel=stylesheet> 的 CSS 文本。
 * - 同源样式表：通过 cssRules 拿到规则文本，直接内联到导出的 <style>；
 * - 跨域样式表（例如 CDN 的 KaTeX）：访问 cssRules 会抛 SecurityError，
 *   降级为一条 <link href="...">，让离线打开时至少浏览器可以尝试联网拉取。
 *
 * 这样导出的 HTML 是「自包含」的：拷给别人在任意浏览器直接打开都是 Cherry 的观感。
 */
const collectDocumentStyles = (): string => {
  const chunks: string[] = [];
  const sheets = Array.from(document.styleSheets);
  for (const sheet of sheets) {
    try {
      const rules = sheet.cssRules;
      if (!rules) continue;
      const cssText = Array.from(rules)
        .map((rule) => rule.cssText)
        .join('\n');
      if (cssText) chunks.push(`<style>\n${cssText}\n</style>`);
    } catch {
      // 跨域样式表：cssRules 不可读，降级为外链 <link>
      if (sheet.href) {
        chunks.push(`<link rel="stylesheet" href="${sheet.href}">`);
      }
    }
  }
  return chunks.join('\n');
};

export const buildFullHtmlDocument = (bodyHtml: string, title: string, previewDom?: HTMLElement | null): string => {
  const lang = typeof navigator !== 'undefined' ? navigator.language || 'en' : 'en';
  const styles = collectDocumentStyles();

  // 保留 previewer 及其 .cherry 祖先容器上的类名（主题、宽度模式等），
  // 否则 .cherry .cherry-previewer xxx 这种带祖先选择器的规则会全部失效，
  // 导出的 HTML 主题（暗色/自定义主题）也会掉。
  //
  // 特别注意：当预览区在编辑器里被隐藏（纯编辑模式）时，previewDom.className 会带上
  // `cherry-previewer--hidden`，而主包 CSS 对这个类是 `width:0; display:none`，
  // 直接写进导出的 HTML 会导致用户打开就是白屏 —— 必须剔除。
  // 顺带把 `cherry-previewer--full` 也去掉（半屏/全屏切换的运行时状态），避免样式漂移。
  const rawPreviewerClass = previewDom?.className ?? 'cherry-previewer';
  const previewerClass =
    rawPreviewerClass
      .replace(/\bcherry-previewer--hidden\b/g, '')
      .replace(/\bcherry-previewer--full\b/g, '')
      .replace(/\s+/g, ' ')
      .trim() || 'cherry-previewer';
  const cherryRoot = previewDom?.closest('.cherry');
  const cherryClass = cherryRoot?.className ?? 'cherry';

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
${styles}
<style>
  /* 导出后没有编辑器双栏布局，让预览区自适应全宽并撑开高度 */
  html, body { margin: 0; padding: 0; background: #fff; }
  body { display: flex; justify-content: center; overflow-y: auto; }
  .${cherryClass.split(/\s+/).join('.')} { width: 100%; max-width: 960px; margin: 0 auto; }
  .${previewerClass.split(/\s+/).filter(Boolean).join('.') || 'cherry-previewer'} {
    width: 100% !important;
    max-height: none !important;
    height: auto !important;
    overflow: visible !important;
    padding: 24px !important;
    box-sizing: border-box;
    position: static !important;
    transform: none !important;
  }
</style>
</head>
<body>
<div class="${cherryClass}">
  <div class="${previewerClass}">
${bodyHtml}
  </div>
</div>
</body>
</html>`;
};

export const exportHtml = async (source: CherryLikeInstance | string, fileName: string): Promise<void> => {
  const path = await askSavePath(fileName, 'html', 'HTML');
  if (!path) return;
  // collectDocumentStyles 会遍历所有 styleSheet.cssRules，大文档 + 主题较多时可能耗时 100~500ms，
  // 加 loading 避免用户以为按钮没响应；快时 toast 一闪而过也不影响体验。
  const loadingId = notifyLoading(t('export.generatingHtml'));
  try {
    const fullHtml =
      typeof source === 'string'
        ? buildFullHtmlDocument(source, fileName)
        : buildFullHtmlDocument(source.previewer.getValue(), fileName, source.previewer.getDomContainer());
    await writeTextFile(path, fullHtml);
    notifySuccess(t('export.html', { path }));
  } finally {
    dismissNotify(loadingId);
  }
};

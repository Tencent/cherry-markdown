import { t } from '../../i18n';
import { preparePreviewer, inferFileName, type CherryLikeInstance, type ExportType } from './shared';
import { exportHtml } from './html';
import { exportMarkdown } from './markdown';
import { exportPdf } from './pdf';

export async function exportMilkdown(markdown: string, html?: string) {
  const name = inferFileName({ getMarkdown: () => markdown });
  return html === undefined ? exportMarkdown(markdown, name) : exportHtml(html, name);
}

export async function runCherryExport(cherry: CherryLikeInstance, type: ExportType) {
  if (!cherry.previewer) throw new Error(t('export.notReady'));
  if (type !== 'markdown') preparePreviewer(cherry.previewer);
  const fileName = inferFileName(cherry);
  switch (type) {
    case 'markdown':
      return exportMarkdown(cherry.getMarkdown(), fileName);
    case 'html':
      return exportHtml(cherry, fileName);
    case 'pdf':
      return exportPdf(cherry, fileName);
    case 'screenShot': {
      const { exportScreenShot } = await import('./image');
      return exportScreenShot(cherry, fileName);
    }
    case 'word': {
      const { exportWord } = await import('./word');
      return exportWord(cherry, fileName);
    }
    default:
      throw new Error(t('export.unknownType', { type }));
  }
}

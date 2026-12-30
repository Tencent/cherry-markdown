import CherryEngine from '@cherry/index.engine.core';
import DOMPurify from 'dompurify';
import { renderOptions } from './renderOptions';

// 独立解析，避免结果预览修改编辑器的目录、缓存和选区。
export function renderResult(markdown: string) {
  const options = renderOptions();
  const engine = new CherryEngine({
    ...options,
    engine: {
      global: { htmlBlackList: '*' },
      syntax: {
        ...options.engine.syntax,
        codeBlock: {
          ...options.engine.syntax.codeBlock,
          copyCode: false,
          editCode: false,
          changeLang: false,
          expandCode: false,
        },
      },
    },
  });
  return DOMPurify.sanitize(engine.makeHtml(markdown), {
    ALLOWED_TAGS: [
      'div',
      'span',
      'a',
      'b',
      'i',
      'u',
      's',
      'sup',
      'sub',
      'mark',
      'details',
      'summary',
      'ruby',
      'rt',
      'kbd',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'p',
      'strong',
      'em',
      'del',
      'ins',
      'blockquote',
      'ul',
      'li',
      'ol',
      'br',
      'pre',
      'code',
      'hr',
      'table',
      'thead',
      'tbody',
      'tr',
      'td',
      'th',
    ],
    ALLOWED_ATTR: ['class', 'data-lines', 'data-type', 'start', 'colspan', 'rowspan', 'align'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}

import { describe, expect, it } from 'vite-plus/test';
import { createHtmlBlockContext } from '../../../src/utils/htmlBlockContext';

describe('HTML context for cached fragments', () => {
  function context(before: string, after: string) {
    const source = before + 'X' + after;
    return createHtmlBlockContext(source)(0, before.length, before.length + 1);
  }

  it.each(['pre', 'code', 'table', 'textarea', 'style', 'script'])('does not fold gaps under %s', (name) => {
    expect(context(`<${name}><div>\n\n`, '\n\n</div>')).toBeUndefined();
  });

  it('only folds trailing whitespace for the nearest matching parent', () => {
    expect(context('<div><section>\n\n', '\n\n</div>')).toEqual({ before: '\n\n', after: '', lines: 1 });
  });

  it('leaves paragraph breaks after text untouched', () => {
    expect(context('<div>text\n\n', '\n\n</div>')).toEqual({ before: '', after: '', lines: 0 });
  });
});

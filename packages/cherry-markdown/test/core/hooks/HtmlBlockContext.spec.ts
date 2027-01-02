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
    expect(context('<div>text\n\n', '\n\n</div>')).toBeUndefined();
  });

  it.each(['<ul>', '<div><span>', '<textarea /><div>', '<div\n align="center">'])(
    'keeps the original paragraph boundary after %s',
    (opening) => {
      expect(context(opening + '\n\n', '')).toBeUndefined();
    },
  );

  it('only resumes folding after the mixed container closes', () => {
    const source = '<div>text X\n\nY</div><section>\n\nZ\n\n</section>';
    const getContext = createHtmlBlockContext(source);
    const first = source.indexOf('X');
    const second = source.indexOf('Y');
    const third = source.indexOf('Z');
    expect(getContext(0, first, first + 1)).toBeUndefined();
    expect(getContext(first + 1, second, second + 1)).toBeUndefined();
    expect(getContext(second + 1, third, third + 1)).toEqual({ before: '\n\n', after: '\n\n', lines: 2 });
  });

  it.each(['pre', 'table', 'code'])('restores context after leaving nested %s', (name) => {
    const source = `<${name}>${'<div>'.repeat(50)}\nX\n${'</div>'.repeat(50)}</${name}><div>\n  Y\n</div>`;
    const getContext = createHtmlBlockContext(source);
    const x = source.indexOf('X');
    const y = source.indexOf('Y');
    expect(getContext(0, x, x + 1)).toBeUndefined();
    expect(getContext(x + 1, y, y + 1)).toEqual({ before: '\n  ', after: '', lines: 0 });
  });
});

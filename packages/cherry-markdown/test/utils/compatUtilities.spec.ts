import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import {
  CODE_PREVIEWER_LANG_SELECT_CLASS_NAME,
  codePreviewLangSelectList,
  getCodePreviewLangSelectElement,
} from '../../src/utils/code-preview-language-setting';
import { downloadByATag } from '../../src/utils/downloadUtil';
import { exportMarkdownFile } from '../../src/utils/export';
import { getExternal } from '../../src/utils/external';
import { replaceLookbehind } from '../../src/utils/lookbehind-replace';
import { platformTransform, transformWechat } from '../../src/utils/platformTransform';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('utils/lookbehind-replace', () => {
  it('returns the input for a missing expression or no matches', () => {
    expect(replaceLookbehind('abc', null as never, vi.fn())).toBe('abc');
    expect(replaceLookbehind('abc', /z/g, vi.fn())).toBe('abc');
  });

  it('buffers global replacements without mutating regex state', () => {
    const regex = /(a)(\d)/g;
    expect(replaceLookbehind('a1-a2', regex, (_match, letter, digit) => `${letter}[${digit}]`)).toBe('a[1]-a[2]');
    expect(regex.lastIndex).toBe(0);
  });

  it('supports overlapping continuous matches', () => {
    const replacer = vi.fn((match: string) => match.toUpperCase());
    expect(replaceLookbehind('aaaa', /(a)(a)/g, replacer, true)).toBe('AAAA');
    expect(replacer).toHaveBeenCalledTimes(3);
  });
});

describe('utils/code-preview-language-setting', () => {
  it('输入提示按名称排序并去重，保留专用渲染语言', () => {
    expect(codePreviewLangSelectList).toEqual([...new Set(codePreviewLangSelectList)].sort());
    expect(codePreviewLangSelectList).toEqual(
      expect.arrayContaining(['latex', 'plantuml', 'ts', 'py', 'yml', 'kotlin', 'elixir', 'haskell']),
    );
  });

  it('菜单只选中当前语言，过滤专用渲染器和辅助组件', () => {
    const html = getCodePreviewLangSelectElement('typescript');
    const container = document.createElement('div');
    container.innerHTML = html;
    const select = container.querySelector('select');

    expect(select?.className).toBe(CODE_PREVIEWER_LANG_SELECT_CLASS_NAME);
    expect(select?.value).toBe('typescript');
    const options = Array.from(container.querySelectorAll('option')).filter((option) => option.value);
    expect(options.filter((option) => option.defaultSelected).map((option) => option.value)).toEqual(['typescript']);
    const values = options.map((option) => option.value);
    expect(values).toEqual(
      expect.arrayContaining(['javascript', 'tex', 'plant-uml', 'plaintext', 'golang', 'c++', 'c#']),
    );
    for (const name of ['latex', 'plantuml', 'markup-templating']) expect(values).not.toContain(name);
  });
});

describe('utils/external', () => {
  it('prefers explicitly injected dependencies', () => {
    const injected = { render: vi.fn() };
    Object.assign(window, { cherryTestExternal: { global: true } });
    expect(getExternal('cherryTestExternal', injected)).toBe(injected);
  });

  it('falls back to dependencies on window', () => {
    const globalDependency = { render: vi.fn() };
    Object.assign(window, { cherryTestExternal: globalDependency });
    expect(getExternal('cherryTestExternal')).toBe(globalDependency);
  });
});

describe('utils/downloadUtil', () => {
  it('configures and activates a temporary anchor', () => {
    const anchor = document.createElement('a');
    const clickSpy = vi.spyOn(anchor, 'click').mockImplementation(() => {});
    const removeSpy = vi.spyOn(anchor, 'remove').mockImplementation(() => {});
    vi.spyOn(document, 'createElement').mockReturnValue(anchor);

    downloadByATag('blob:test', 'document.md');

    expect(anchor.href).toBe('blob:test');
    expect(anchor.download).toBe('document.md');
    expect(clickSpy).toHaveBeenCalledOnce();
    expect(removeSpy).toHaveBeenCalledOnce();
  });
});

describe('Markdown export', () => {
  it('releases each temporary object URL after starting the download', () => {
    const create = vi.fn().mockReturnValueOnce('blob:first').mockReturnValueOnce('blob:second');
    const revoke = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const mockURL = class extends URL {
      static createObjectURL = create;
      static revokeObjectURL = revoke;
    };
    vi.stubGlobal('URL', mockURL);

    try {
      exportMarkdownFile('# First', 'first');
      exportMarkdownFile('# Second', 'second');

      expect(click).toHaveBeenCalledTimes(2);
      expect(revoke.mock.calls).toEqual([['blob:first'], ['blob:second']]);
      expect(click.mock.invocationCallOrder[0]).toBeLessThan(revoke.mock.invocationCallOrder[0]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('utils/platformTransform', () => {
  it('normalizes invalid HTML inputs and rejects unsupported platforms', async () => {
    await expect(platformTransform('', 'wechat')).resolves.toBe('');
    await expect(platformTransform(null as never, 'wechat')).resolves.toBe('');
    await expect(platformTransform('<p>content</p>', 'unknown' as never)).rejects.toThrow('platform not support');
  });

  it('retains the URL of a failed image and finishes the WeChat export', async () => {
    const canvasContext = {} as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(canvasContext);
    const image = document.createElement('img');
    vi.spyOn(window, 'Image').mockImplementation(function () {
      return image;
    });
    const url = 'https://example.com/missing.png';
    const transformed = transformWechat(`<img src="${url}"><a href="https://example.com">link</a>`);
    image.dispatchEvent(new Event('error'));

    await expect(transformed).resolves.toBe(`<img src="${url}"><a >link</a>`);
  }, 1000);

  it('converts supported HTML structures for WeChat', async () => {
    const html = [
      '<figure data-lines="1"><div class="chart">chart</div></figure>',
      '<a class="link" href="https://example.com">link</a>',
      '<div style="color:red;width: 640px;height:20px;">wide</div>',
    ].join('');

    const transformed = await transformWechat(html);

    expect(transformed).toContain('<figure data-lines="1"><p class="chart">chart</p></figure>');
    expect(transformed).toContain('<a class="link" >link</a>');
    expect(transformed).toContain('width: 100%');
  });
});

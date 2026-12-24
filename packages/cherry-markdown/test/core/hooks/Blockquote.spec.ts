import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import Blockquote from '../../../src/core/hooks/Blockquote';
import CherryEngine from '../../../src/index.engine.core';
import { hashHex } from '../../../src/utils/hash';

const sentenceMake = (markdown: string) => ({ html: markdown });

function createBlockquote(render = (markdown: string) => `<p>${markdown}</p>`) {
  const hook = new Blockquote();
  const makeHtmlForBlockquote = vi.fn(render);
  Object.defineProperty(hook, '$engine', {
    value: {
      hash: (markdown: string) => hashHex(markdown),
      makeHtmlForBlockquote,
    },
  });
  return { hook, makeHtmlForBlockquote };
}

describe('core/hooks/Blockquote', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
  });

  it('leaves text without blockquote syntax unchanged', () => {
    const { hook, makeHtmlForBlockquote } = createBlockquote();

    expect(hook.makeHtml('ordinary paragraph', sentenceMake)).toBe('ordinary paragraph');
    expect(makeHtmlForBlockquote).not.toHaveBeenCalled();
  });

  it('renders multiline quote content and annotates every nested heading', () => {
    const { hook, makeHtmlForBlockquote } = createBlockquote(
      (markdown) => `<h1 id="one">${markdown}</h1><h6 id="two">Last</h6>`,
    );
    const markdown = '> # Heading\n> **quoted**';
    const html = hook.restoreCache(hook.makeHtml(markdown, sentenceMake));
    const container = document.createElement('div');
    container.innerHTML = html;
    const quote = container.querySelector('blockquote');

    expect(makeHtmlForBlockquote).toHaveBeenCalledOnce();
    expect(makeHtmlForBlockquote).toHaveBeenCalledWith(' # Heading\n **quoted**');
    expect(quote?.getAttribute('data-sign')).toBe(`${hashHex(markdown)}_2`);
    expect(quote?.getAttribute('data-lines')).toBe('2');
    expect(quote?.querySelectorAll('[data-in-blockquote="true"]')).toHaveLength(2);
    expect(quote?.querySelector('h1')?.textContent).toContain('# Heading');
  });

  it('recognizes alert markers only when they occupy the first quote line', () => {
    const { hook, makeHtmlForBlockquote } = createBlockquote();
    const inline = hook.restoreCache(hook.makeHtml('> [!NOTE] this is a quotation', sentenceMake));
    const alert = hook.restoreCache(hook.makeHtml('> [!NOTE]  \n> Alert content', sentenceMake));

    expect(inline).not.toContain('cherry-alert');
    expect(makeHtmlForBlockquote).toHaveBeenCalledWith(' [!NOTE] this is a quotation');
    expect(alert).toContain('data-alert-type="note"');
    expect(alert).toContain('Alert content');
  });

  it('reuses both the paragraph cache and nested rendering cache', () => {
    const { hook, makeHtmlForBlockquote } = createBlockquote();
    const markdown = '> cached quote';
    const first = hook.makeHtml(markdown, sentenceMake);
    const second = hook.makeHtml(markdown, sentenceMake);

    expect(second).toBe(first);
    expect(makeHtmlForBlockquote).toHaveBeenCalledOnce();
    expect(hook.restoreCache(second)).toContain('<p> cached quote</p>');
  });

  it('keeps raw block HTML following quote content outside the blockquote', () => {
    const { hook, makeHtmlForBlockquote } = createBlockquote();
    const markdown = '> quoted\n<div class="outside">after</div>';
    const html = hook.restoreCache(hook.makeHtml(markdown, sentenceMake));
    const container = document.createElement('div');
    container.innerHTML = html;

    expect(makeHtmlForBlockquote).toHaveBeenCalledWith(' quoted');
    expect(container.querySelector('blockquote .outside')).toBeNull();
    expect(container.querySelector(':scope > .outside')?.textContent).toBe('after');
    expect(container.querySelector('blockquote')?.getAttribute('data-lines')).toBe('2');
  });

  it('strips quote prefixes of fenced code blocks with or without space after ">"', () => {
    const engine = new CherryEngine({});
    const withSpace = engine.makeHtml('> ```js\n> const a = 1;\n>```\n');
    const withoutSpace = engine.makeHtml('>```js\n> const a = 1;\n>```\n');
    const withClosingSpace = engine.makeHtml('> ```js\n> const a = 1;\n> ```\n');

    [withSpace, withClosingSpace].forEach((html) => {
      const container = document.createElement('div');
      container.innerHTML = html;
      const codeLines = container.querySelectorAll('blockquote pre code .code-line');
      expect(codeLines).toHaveLength(1);
      expect(codeLines[0].textContent).toContain('const a = 1;');
      expect(container.querySelector('blockquote pre code')?.textContent).not.toContain('>');
    });
    const plain = document.createElement('div');
    plain.innerHTML = withoutSpace;
    expect(plain.querySelectorAll('blockquote pre code .code-line')).toHaveLength(1);
  });

  it('counts only source lines when a quoted fence is completed before another block', () => {
    const engine = new CherryEngine({});
    const container = document.createElement('div');
    const open = '> ```js\n> aaa';
    // 同一引擎反复切换真实闭合与自动补全，避免相同的渲染内容复用错误的行数。
    for (const closed of [false, true, false]) {
      container.innerHTML = engine.makeHtml(`${open + (closed ? '\n> ```' : '')}\n\nbbb\n\n# tail`);
      expect(container.querySelector('blockquote [data-type="codeBlock"]')?.getAttribute('data-lines')).toBe(
        closed ? '3' : '2',
      );
      expect(container.querySelector('blockquote')?.getAttribute('data-lines')).toBe(closed ? '3' : '2');
      expect(container.querySelector('blockquote + p')?.textContent?.trim()).toBe('bbb');
    }
  });

  it('keeps the next fence independent of an auto-closed quote', () => {
    const engine = new CherryEngine({});
    const container = document.createElement('div');
    container.innerHTML = engine.makeHtml('> ~~~js\n> a\n> b\n\n```js\ntext\n```');
    const blocks = container.querySelectorAll('[data-type="codeBlock"]');
    expect(Array.from(blocks, (block) => block.getAttribute('data-lines'))).toEqual(['3', '4']);
    expect(blocks[1].closest('blockquote')).toBeNull();
  });

  it('counts the leading blank once across repeated quoted fences and cache hits', () => {
    const engine = new CherryEngine({});
    const container = document.createElement('div');
    const fence = '> ```js\n> a\n> ```';
    for (const prefix of ['', 'intro\n\n', 'intro\n']) {
      const md = `${prefix}${fence}\n\n${fence}\n\npost\n\n# tail`;
      container.innerHTML = engine.makeHtml(md);
      const lines = Array.from(container.children, (el) => Number(el.getAttribute('data-lines')));
      expect(lines.reduce((sum, n) => sum + n, 0)).toBe(md.split('\n').length);
      expect(Array.from(container.querySelectorAll('blockquote'), (el) => el.dataset.lines)).toEqual([
        prefix.endsWith('\n\n') ? '4' : '3',
        '4',
      ]);
    }
  });

  it.each([
    { name: 'nested', body: '> > ~~~js\n> > a\n> > ~~~', quoteLines: '4', childLines: ['3'] },
    { name: 'auto-closed nested', body: '> > ~~~js\n> > a', quoteLines: '3', childLines: ['2'] },
    { name: 'consecutive', body: '> ~~~js\n> a\n> ~~~\n> ~~~js\n> b\n> ~~~', quoteLines: '7', childLines: ['3', '3'] },
  ])('maps source lines across $name fences inside a quote', ({ body, quoteLines, childLines }) => {
    const engine = new CherryEngine({});
    const container = document.createElement('div');
    container.innerHTML = engine.makeHtml(`intro\n\n${body}\n\npost\n\n# tail`);
    expect(Array.from(container.children, (el) => el.getAttribute('data-lines'))).toEqual(['1', quoteLines, '2', '2']);
    const blocks = container.querySelectorAll('blockquote [data-type="codeBlock"]');
    expect(Array.from(blocks, (el) => el.getAttribute('data-lines'))).toEqual(childLines);
  });

  it('keeps the same quote and line counts on custom renderer cache hits', () => {
    const chart = { render: () => '<b>chart</b>' };
    const engine = new CherryEngine({ engine: { syntax: { codeBlock: { customRenderer: { chart } } } } });
    const container = document.createElement('div');
    for (const prefix of ['intro\n\n', '', 'before\n\n']) {
      container.innerHTML = engine.makeHtml(`${prefix}> ~~~chart\n> x\n> ~~~\n\npost`);
      expect(container.querySelector('blockquote')?.getAttribute('data-lines')).toBe(prefix ? '4' : '3');
      expect(container.querySelector('blockquote [data-type="chart"]')?.getAttribute('data-lines')).toBe('3');
    }
  });

  it('strips nested quote prefixes while preserving leading ">" inside code', () => {
    const engine = new CherryEngine({});
    const html = engine.makeHtml('> > ```js\n> >   > nested\n> > ```\n');
    const container = document.createElement('div');
    container.innerHTML = html;

    expect(container.querySelectorAll('blockquote blockquote')).toHaveLength(1);
    expect(container.querySelector('pre code')?.textContent).toContain('> nested');
  });
});

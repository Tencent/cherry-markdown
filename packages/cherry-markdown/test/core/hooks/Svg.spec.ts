import { describe, expect, it, vi } from 'vite-plus/test';
import { sanitizer } from '../../../src/Sanitizer';
import * as svgTag from '../../../src/utils/svgTag';
import CherryEngine from '../../../src/index.engine.core';

describe('progressive SVG', () => {
  const createStream = () =>
    new CherryEngine({ engine: { global: { flowSessionContext: true, flowSessionCursor: 'CURSOR' } } });
  const start = '<svg><rect width="20" height="10"/>';
  const parse = (html: string) => {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content;
  };

  it('scans once while drawing, closing and resuming plain text', () => {
    const engine = createStream();
    const scan = vi.spyOn(svgTag, 'scanSvgTags');
    try {
      for (const tail of ['', '</svg>', '</svg>\n\nafter']) {
        scan.mockClear();
        engine.makeHtml(start + tail);
        expect(scan, tail).toHaveBeenCalledTimes(1);
      }
    } finally {
      scan.mockRestore();
    }
  });

  it('uses the updated offsets after encoding and newline normalization', () => {
    const doc = parse(createStream().makeHtml(`cost $5\r\n${start}<svg><circle/><path d="M0`));
    expect(doc.querySelector('svg svg circle')).not.toBeNull();
    expect(doc.textContent).toContain('cost $5');
    expect(doc.textContent).not.toMatch(/CURSOR|<path/);
  });

  it('keeps metadata and subsequent shapes inside the drawing at every split', () => {
    const engine = createStream();
    const source = `${start}<metadata>abc</metadata><circle/></svg>`;
    for (let i = start.length; i < source.length; i += 1) {
      const frame = source.slice(0, i);
      const doc = parse(engine.makeHtml(frame));
      expect(doc.querySelector('svg rect'), frame).not.toBeNull();
      expect(!!doc.querySelector('svg circle'), frame).toBe(frame.includes('<circle/>'));
      expect(doc.textContent, frame).not.toMatch(/CURSOR|<circle|<\/metadata/);
    }
    expect(parse(engine.makeHtml(source)).textContent).toContain('CURSOR');
  });

  it.each(['<https://example.org>', '<a@example.org>', '< 3'])('recovers a paragraph starting with %s', (body) => {
    const engine = createStream();
    const tail = `${body}\n\n**after**`;
    const expected = parse(engine.makeHtml(tail));
    const doc = parse(engine.makeHtml(`${start}\n\n${tail}`));
    expect(doc.querySelector('svg rect')).not.toBeNull();
    expect(doc.querySelector('a')?.getAttribute('href')).toBe(expected.querySelector('a')?.getAttribute('href'));
    expect(doc.querySelector('strong')?.textContent).toBe('after');
    expect(doc.textContent?.trim()).toBe(expected.textContent?.trim());
  });

  it.each(['style', 'script'])('ignores SVG boundaries inside %s at every split', (tag) => {
    const content = tag === 'style' ? '.a::after { content: "</svg>"; }' : 'const s = "</svg>";';
    const hidden = `<${tag} data-x=">">${content}<svg><image href="https://example.org/a"/></${tag}>`;
    const source = `${start}${hidden}<circle/></svg>\n\n**after**`;
    const engine = createStream();
    for (let end = start.length; end <= source.length; end += 1) {
      const frame = source.slice(0, end);
      const doc = parse(engine.makeHtml(frame));
      expect(doc.querySelector('svg rect'), frame).not.toBeNull();
      expect(doc.querySelector('style,script,image,svg svg'), frame).toBeNull();
      expect(!!doc.querySelector('svg circle'), frame).toBe(frame.includes('<circle/>'));
      if (end <= start.length + hidden.length) expect(doc.textContent, frame).not.toContain('CURSOR');
    }
    for (const instance of [engine, new CherryEngine({})]) {
      const doc = parse(instance.makeHtml(source));
      expect(doc.querySelector('svg circle')).not.toBeNull();
      expect(doc.querySelector('strong')?.textContent).toBe('after');
      expect(doc.textContent).not.toMatch(/content:|const s|example.org/);
    }
  });

  it('keeps completed shapes at every split of a nested drawing', () => {
    const engine = createStream();
    const circle = '<circle aria-label="a > b" r="5"/>';
    const path = '<path d="M0 0"/>';
    const source = `${start}<!-- </svg> --><svg x="4">${circle}<svg/><![CDATA[</svg>]]>${path}</svg></svg>`;
    for (let end = 1; end <= source.length; end += 1) {
      const frame = source.slice(0, end);
      const doc = parse(engine.makeHtml(frame));
      expect(!!doc.querySelector('svg > rect'), frame).toBe(frame.includes(start));
      expect(!!doc.querySelector('svg > svg > circle'), frame).toBe(frame.includes(circle));
      expect(!!doc.querySelector('svg > svg > path'), frame).toBe(frame.includes(path));
      expect(doc.textContent, frame).not.toMatch(/<(?:rect|circle|path)|~~C/);
    }
    expect(parse(engine.makeHtml(`${start}<text>hello`)).querySelector('text')?.textContent).toBe('hello');
    expect(parse(engine.makeHtml(`${source} **done**`)).querySelector('strong')?.textContent).toBe('done');
  });

  it('preserves earlier diagrams and Markdown when the next SVG is split', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const prefix = `${start}</svg>\n\n**before** `;
    for (const tail of ['<svg', '<svg width="20', '<svg aria-label="a > b']) {
      const doc = parse(engine.makeHtml(prefix + tail));
      expect(doc.querySelectorAll('svg')).toHaveLength(1);
      expect(doc.querySelector('strong')?.textContent).toBe('before');
      expect(doc.textContent).not.toContain('<svg');
    }
    const doc = parse(engine.makeHtml(`${prefix}${start}<circle aria-label="a > b`));
    expect(doc.querySelectorAll('svg > rect')).toHaveLength(2);
    expect(doc.querySelector('p > svg > circle')).toBeNull();
    expect(doc.querySelector('p > svg > rect')).not.toBeNull();
  });

  it('hides the cursor only until the outer SVG closes', () => {
    const engine = createStream();
    const nested = `${start}<svg><circle r="2"/></svg>`;
    for (const tail of ['', '<', '</', '</sv', '</svg', '</svg ']) {
      const doc = parse(engine.makeHtml(nested + tail));
      expect(doc.querySelector('svg > svg > circle')).not.toBeNull();
      expect(doc.textContent).not.toContain('CURSOR');
    }
    const closed = parse(engine.makeHtml(`${nested}</svg> **after**`));
    expect(closed.querySelector('strong')?.textContent).toBe('after');
    expect(closed.textContent).toContain('CURSOR');
  });

  it('keeps selfClosing opt-in outside streams', () => {
    const plain = new CherryEngine({});
    const enabled = new CherryEngine({ engine: { syntax: { svg: { selfClosing: true } } } });
    expect(parse(plain.makeHtml(start)).querySelector('rect')).toBeNull();
    expect(parse(plain.makeHtml(`${start}</svg>`)).querySelector('rect')).not.toBeNull();
    expect(parse(enabled.makeHtml(start)).querySelector('rect')).not.toBeNull();
  });

  it('keeps the stream cursor when svg is disabled', () => {
    const disabled = new CherryEngine({
      engine: { syntax: { svg: false }, global: { flowSessionContext: true, flowSessionCursor: 'CURSOR' } },
    });
    const result = parse(disabled.makeHtml(start));
    expect(result.querySelector('rect')).toBeNull();
    expect(result.textContent).toContain('CURSOR');
  });

  it('uses the SVG sanitizer on pending and complete drawings', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    for (const tail of ['', '</svg>']) {
      const doc = parse(engine.makeHtml(`${start}<svg/><circle onload="noop()"/><script>ignored</script>${tail}`));
      expect(doc.querySelector('svg > circle')).not.toBeNull();
      expect(doc.querySelector('script,[onload]')).toBeNull();
      expect(doc.textContent).not.toContain('</svg>');
    }
  });

  it('recovers paragraphs, table rows and list items after an interrupted drawing', () => {
    const engine = createStream();
    for (const [source, selector] of [
      [`before ${start}\n\n**after**`, 'strong'],
      [`${start}\n\n## after`, 'h2'],
      [`| a | b |\n| --- | --- |\n| icon | ${start}\n| after | text |`, 'tbody tr:nth-child(2) td'],
      [`- icon ${start}\n- after`, 'li:nth-child(2)'],
      ['- icon <svg width="10"\n    height="10"><rect/>\n- after', 'li:nth-child(2)'],
    ]) {
      const doc = parse(engine.makeHtml(source));
      expect(doc.querySelector('svg rect'), source).not.toBeNull();
      expect(doc.querySelector(selector)?.textContent, source).toContain('after');
      expect(doc.querySelector('svg')?.textContent).not.toContain('after');
      expect(doc.textContent).toContain('CURSOR');
    }
  });

  it.each(['-', '1.'])('recovers the next %s item after a nested SVG on a continuation line', (marker) => {
    const engine = createStream();
    const prefix = `${marker} first\n   ${start}<svg><circle r="2"/>`;
    const pending = parse(engine.makeHtml(prefix));
    expect(pending.textContent).not.toContain('CURSOR');
    const doc = parse(engine.makeHtml(`${prefix}\n${marker} **next**`));
    expect(doc.querySelector('svg > svg > circle')).not.toBeNull();
    expect(doc.querySelector('li strong')?.textContent).toBe('next');
    expect(doc.querySelector('svg')?.textContent).not.toContain('next');
    expect(doc.textContent).toContain('CURSOR');
  });

  it('resumes streaming after a recovered drawing and respects the next unclosed root', () => {
    const engine = createStream();
    const prefix = `${start}<svg/>\n\n**after**\n\n${start}`;
    const pending = parse(engine.makeHtml(prefix));
    expect(pending.querySelectorAll('svg rect')).toHaveLength(2);
    expect(pending.querySelector('strong')?.textContent).toBe('after');
    expect(pending.textContent).not.toMatch(/CURSOR|<\/svg>/);
    const complete = parse(engine.makeHtml(`${prefix}</svg>`));
    expect(complete.querySelectorAll('svg rect')).toHaveLength(2);
    expect(complete.textContent).toContain('CURSOR');
  });

  it('keeps bare tag mentions and independently renders subsequent examples', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const doc = parse(engine.makeHtml(`说明 <svg> 标签：${start}</svg>\n\n说明 <svg> 标签\n\n${start}</svg>`));
    expect(doc.textContent).toContain('说明 <svg> 标签');
    expect(doc.querySelectorAll('svg')).toHaveLength(2);
    expect(doc.querySelectorAll('svg rect')).toHaveLength(2);
  });

  it('preserves multiline SVG content while streaming and when closed', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const source = `${start}<!-- a\n\n- b --><svg><text>one\n\n- two</text></svg><path d="M0 0\n L2 2"/>`;
    for (const tail of ['', '</svg>']) {
      const doc = parse(engine.makeHtml(source + tail));
      expect(doc.querySelector('svg text')?.textContent).toContain('- two');
      expect(doc.querySelector('svg path')).not.toBeNull();
      expect(doc.querySelector('li')).toBeNull();
    }
  });

  it('keeps completed CDATA and shapes when the next element is split inside an attribute', () => {
    const engine = createStream();
    const prefix = `${start}<text><![CDATA[it's ok]]>`;
    const suffix = '</text><path aria-label="a > b" d="M0 0"/>';
    for (let i = 0; i <= suffix.length; i += 1) {
      const frame = prefix + suffix.slice(0, i);
      const doc = parse(engine.makeHtml(frame));
      expect(doc.querySelector('text')?.textContent, frame).toBe("it's ok");
      expect(doc.querySelector('rect'), frame).not.toBeNull();
      expect(!!doc.querySelector('path'), frame).toBe(i === suffix.length);
      expect(doc.textContent, frame).not.toContain('CURSOR');
    }
  });

  it('discards tentative boundaries for closed drawings and recovers only interrupted ones', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const source = `${start}\n\n**inside**<circle/></svg>\n\n${start}\n\n**after** 2 < 3\n\n${start}</svg>`;
    const doc = parse(engine.makeHtml(source));
    expect(doc.querySelector('svg circle')).not.toBeNull();
    expect(doc.querySelectorAll('svg rect')).toHaveLength(3);
    expect(doc.querySelectorAll('strong')).toHaveLength(1);
    expect(doc.querySelector('strong')?.textContent).toBe('after');
  });

  it('also filters standalone drawings outside streaming mode', () => {
    const engine = new CherryEngine({});
    const doc = parse(engine.makeHtml('<svg><image href="https://example.org/a"/><path fill="url(#local)"/></svg>'));
    expect(doc.querySelector('image[href]')).toBeNull();
    expect(doc.querySelector('path')?.getAttribute('fill')).toBe('url(#local)');
  });

  it('blocks external SVG resources on every frame without touching local references or Markdown images', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const source =
      '<svg><defs><linearGradient id="g"/></defs><rect fill="url(#g)" style="stroke: red"/>' +
      '<linearGradient href="#g"/><image href="https://example.org/a"/><image xlink:href="//example.org/b"/>' +
      '<image href="relative.png"/><circle fill="url(https://example.org/c)" style="filter:url(/d)"/>' +
      '<path stroke="u&#114;l(/e)"/>';
    for (const tail of ['', '</svg>']) {
      const doc = parse(engine.makeHtml(source + tail));
      expect(doc.querySelector('svg')?.outerHTML).not.toMatch(/example|relative|url\(\//);
      expect(doc.querySelector('rect')?.getAttribute('fill')).toBe('url(#g)');
      expect(doc.querySelector('rect')?.getAttribute('style')).toContain('red');
      expect(doc.querySelector('svg [href]')?.getAttribute('href')).toBe('#g');
    }
    expect(
      parse(engine.makeHtml('![test](https://example.org/a)')).querySelector('img')?.getAttribute('src'),
    ).toContain('example.org');
  });

  it('keeps nested and ordered list continuations in the correct item while streaming', () => {
    const engine = createStream();
    const icon = '<svg width="14"><rect width="14" height="14"/></svg>';
    for (const [prefix, selector] of [
      ['1. first\n2. second\n   ', 'ol > li:nth-child(2)'],
      ['- parent\n  - child\n    ', 'ul > li > ul > li'],
    ]) {
      const doc = parse(engine.makeHtml(prefix + icon));
      expect(doc.querySelectorAll('svg')).toHaveLength(1);
      expect(doc.querySelector(`${selector} > div > svg rect`)).not.toBeNull();
      expect(doc.querySelector('ul,ol')?.getAttribute('data-lines')).toBe('3');
    }
  });

  it.each([false, true])('keeps a continuation SVG inside its list item (flow=%s)', (flowSessionContext) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext } } });
    const icon = '<svg width="14"><rect width="14" height="14"/></svg>';
    const source = `- A\n- B ${icon}\n  ${icon}\n- C`;
    for (const md of [
      source,
      source,
      source.replace('  <svg', '  <svg\n '),
      source.replace('\n  <svg', '\n\n  <svg'),
    ]) {
      const doc = parse(engine.makeHtml(md));
      expect(doc.querySelectorAll('ul')).toHaveLength(1);
      expect(doc.querySelectorAll('li')).toHaveLength(3);
      expect(doc.querySelectorAll('li:nth-child(2) svg')).toHaveLength(2);
      expect(doc.querySelector('li:nth-child(2) p:empty')).toBeNull();
      expect(doc.querySelector('ul')?.getAttribute('data-lines')).toBe(String(md.split('\n').length));
    }
    expect(parse(engine.makeHtml(`- A\n${icon}\n- B`)).querySelector('li svg')).toBeNull();
  });

  it.each([false, true])('respects list content columns and preserves continuation order (flow=%s)', (flowSessionContext) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext } } });
    const svg = '<svg width="14"><rect fill="red"/></svg>';
    const outside = parse(engine.makeHtml(`- A\n\n ${svg}\n\nend`));
    expect(outside.querySelector('li svg')).toBeNull();
    expect(outside.querySelector('div + p')?.getAttribute('data-lines')).toBe('2');
    for (const marker of ['-', '1.', '10.']) {
      for (const width of [1, 2, 3]) {
        const input = `${marker} A\n\n${' '.repeat(width)}${svg}\n- C`;
        const doc = parse(engine.makeHtml(input));
        expect(doc.querySelectorAll('svg')).toHaveLength(1);
        expect(!!doc.querySelector('li svg')).toBe(width >= marker.length + 1);
        expect(doc.querySelectorAll('li')).toHaveLength(2);
      }
    }
    for (const color of ['red', 'blue', 'red']) {
      const input = `- A\n  - B\n\n  ${svg.replace('red', color)}\n  tail\n- C`;
      const doc = parse(engine.makeHtml(input));
      expect(doc.querySelector('li > ul + div > svg rect')?.getAttribute('fill')).toBe(color);
      expect(doc.querySelector('li > ul + div + p')?.textContent).toBe('tail');
      expect(doc.querySelector('ul')?.getAttribute('data-lines')).toBe('6');
    }
  });

  it.each([false, true])('keeps block ownership when text follows an SVG (flow=%s)', (flowSessionContext) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext } } });
    const svg = '<svg width="12"><rect fill="red"/></svg>';
    for (const [prefix, owner] of [
      ['- A\n\n ', undefined],
      ['10. A\n\n  ', undefined],
      ['- A\n\n  ', 'A'],
      ['- A\n  - B\n\n  ', 'A'],
      ['- A\n  - B\n    ', 'B'],
    ] as const) {
      for (const tail of ['', '说', '说明', ' **说明**', ` ${svg}`, '']) {
        const doc = parse(engine.makeHtml(`${prefix}${svg}${tail}\n- C`));
        const icons = doc.querySelectorAll('svg');
        expect(icons).toHaveLength(tail.includes('<svg') ? 2 : 1);
        for (const icon of icons) {
          expect(icon.closest('li')?.querySelector('p')?.textContent).toBe(owner);
        }
        if (tail.includes('说')) expect(doc.textContent).toContain(tail.includes('明') ? '说明' : '说');
        const items = doc.querySelectorAll('li');
        expect(items[items.length - 1]?.textContent).toBe('C');
      }
    }
  });

  it('keeps list signatures and leading blank lines around standalone blocks', () => {
    const engine = createStream();
    const read = (color: string) => {
      const icon = `<svg width="12"><rect fill="${color}"/></svg>`;
      const doc = parse(engine.makeHtml(`- A\n\n ${icon}\n\n- C\n\n ${icon}\n- D`));
      expect(Array.from(doc.children, (el) => el.tagName)).toEqual(['UL', 'DIV', 'UL', 'DIV', 'UL']);
      expect(Array.from(doc.children, (el) => el.getAttribute('data-lines'))).toEqual(['1', '2', '2', '2', '1']);
      expect(Array.from(doc.querySelectorAll('rect'), (el) => el.getAttribute('fill'))).toEqual([color, color]);
      return Array.from(doc.querySelectorAll('ul'), (el) => el.getAttribute('data-sign'));
    };
    const signs = read('red');
    expect(new Set(signs).size).toBe(3);
    expect(read('blue')).toEqual(signs);
  });

  it('keeps source boundaries across task markers and multibyte text', () => {
    const engine = createStream();
    const svg = '<svg width="12"><rect fill="red"/></svg>';
    for (const marker of ['[x] 中文🐱', '[ ] **任务**', '[\n] text']) {
      const doc = parse(engine.makeHtml(`- ${marker}\n\n ${svg}\n\n- [ ] after`));
      expect(Array.from(doc.children, (el) => el.tagName)).toEqual(['UL', 'DIV', 'UL']);
      expect(doc.querySelector('div > svg rect')?.getAttribute('fill')).toBe('red');
      expect(doc.querySelectorAll('.check-list-item')).toHaveLength(marker.includes('\n') ? 1 : 2);
      expect(doc.lastElementChild?.getAttribute('data-lines')).toBe('2');
    }
  });

  it.each([false, true])('keeps list content in source order after a parent continuation (nested=%s)', (listNested) => {
    const engine = new CherryEngine({ engine: { syntax: { list: { listNested, indentSpace: 2 } } } });
    const icon = '<svg width="12"><rect/></svg>';
    for (const tail of ['     - C\n    - D', '    - C\n  - D', '      - C\n- D']) {
      const md = `- A\n  - B\n  ${icon}\n${tail}\n- E`;
      for (const source of [md, md.replace('D', 'DD'), md]) {
        const doc = parse(engine.makeHtml(source));
        expect(doc.querySelector('li > ul + div > svg')).not.toBeNull();
        expect(doc.querySelector('ul')?.getAttribute('data-lines')).toBe('6');
        doc.querySelector('svg')?.replaceWith('V');
        expect(doc.textContent?.replace(/\s/g, '')).toBe(source === md ? 'ABVCDE' : 'ABVCDDE');
      }
    }
  });

  it('reuses only unchanged sanitized blocks across list updates', () => {
    const engine = createStream();
    const sanitize = vi.spyOn(sanitizer, 'sanitize');
    const icon = (color: string) => `<svg width="14"><rect fill="${color}" onload="noop()"/></svg>`;
    try {
      for (const [color, count] of [
        ['red', 2],
        ['blue', 1],
        ['red', 0],
      ] as const) {
        sanitize.mockClear();
        const doc = parse(engine.makeHtml(`- a\n  ${icon('green')}\n- b\n  ${icon(color)}`));
        expect(sanitize.mock.calls.filter(([text]) => String(text).startsWith('<svg '))).toHaveLength(count);
        expect(Array.from(doc.querySelectorAll('li rect'), (r) => r.getAttribute('fill'))).toEqual(['green', color]);
        expect(doc.querySelector('[onload]')).toBeNull();
        expect(doc.querySelector('ul')?.getAttribute('data-lines')).toBe('4');
      }
    } finally {
      sanitize.mockRestore();
    }
  });

  it('keeps line counts and block placement current when the same SVG moves', () => {
    const engine = createStream();
    const icon = '<svg width="14">\n<rect width="14" height="14"/>\n</svg>';
    for (const gap of ['\n  ', '\n\n  ', '\n', '\n  ']) {
      const source = `- item${gap}${icon}\n- after`;
      const doc = parse(engine.makeHtml(source));
      expect(doc.querySelectorAll('svg')).toHaveLength(1);
      expect(!!doc.querySelector('li svg')).toBe(gap.endsWith('  '));
      const lines = Array.from(doc.children).reduce((sum, el) => sum + Number(el.getAttribute('data-lines')), 0);
      expect(lines).toBe(source.split('\n').length);
    }
  });

  it.each([
    [':::success T', ':::'],
    ['+++ T', '+++'],
  ])('preserves container lines and spacing in %s', (open, close) => {
    const e = createStream();
    const svg = '<svg width="14"><rect width="14" height="14"/></svg>';
    for (const body of [`A\n  ${svg}`, `- A\n  ${svg}\n- B`]) {
      const source = [open, body, close].join('\n');
      const doc = parse(e.makeHtml(source));
      expect(doc.firstElementChild?.getAttribute('data-lines')).toBe(String(source.split('\n').length));
      expect(doc.querySelectorAll('svg')).toHaveLength(1);
      expect(doc.querySelector('br')).toBeNull();
    }
  });

  it('distinguishes a leading empty line from a list continuation in both orders', () => {
    const icon = '<svg width="14"><rect width="14" height="14"/></svg>';
    for (const order of [
      [0, 1, 0],
      [1, 0, 1],
    ]) {
      const e = createStream();
      for (const i of order) {
        const doc = parse(e.makeHtml(i ? `- A\n  ${icon}\n- B` : `\n  ${icon}`));
        expect(doc.firstElementChild?.getAttribute('data-lines')).toBe(i ? '3' : '2');
      }
    }
  });

  it('keeps SVG cache keys readable by independently bundled paragraph hooks', async () => {
    vi.resetModules();
    const { default: ExternalBase } = await import('../../../src/core/ParagraphBase');
    const keys: string[] = [];
    class Container extends ExternalBase {
      static HOOK_NAME = 'externalContainer';

      constructor() {
        super({ needCache: true });
      }

      makeHtml(source: string) {
        return source.replace(/\n\+\+(\n[\s\S]+?\n)\+\+\n/g, (whole, body) => {
          // 独立打包的插件仍按原有格式读取块级和行内缓存。
          keys.push(...(body.match(/~~C[^$]+\$/g) || []));
          const lines = this.getLineCount(whole);
          const sign = this.$engine.hash(whole);
          const html = `<div class="external" data-sign="${sign}" data-lines="${lines}">${body}</div>`;
          return this.pushCache(html, sign, lines);
        });
      }
    }
    const engine = new CherryEngine({
      engine: {
        global: { flowSessionContext: true },
        customSyntax: { externalContainer: { syntaxClass: Container, before: 'normalParagraph' } },
      },
    });
    for (const color of ['orange', 'green']) {
      keys.length = 0;
      const icon = `<svg width="14"><rect fill="${color}"/></svg>`;
      const doc = parse(engine.makeHtml(`text\n\n++\nA\n  ${icon}\n++\n\nend`));
      expect(keys).toEqual([expect.stringMatching(/^~~C\d+I\w+_L1\$/)]);
      expect(doc.querySelector('.external')?.getAttribute('data-lines')).toBe('5');
      expect(doc.querySelector('.external rect')?.getAttribute('fill')).toBe(color);

      keys.length = 0;
      const inline = parse(engine.makeHtml(`text\n\n++\nA ${icon}\n++\n\nend`));
      expect(keys).toEqual([expect.stringMatching(/^~~C\d+I!\w+_L1\$/)]);
      expect(inline.querySelector('.external rect')?.getAttribute('fill')).toBe(color);
    }
  });

  it('keeps the existing automatic heading anchor with inline SVG', () => {
    const doc = parse(new CherryEngine({}).makeHtml('## T <svg width="14"><rect width="14" height="14"/></svg>'));
    expect(doc.querySelector('h2')?.id).toMatch(/-l1$/);
  });
});

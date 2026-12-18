import { describe, expect, it, vi } from 'vite-plus/test';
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
    expect(doc.querySelector('svg rect')).toBeNull();
    expect(doc.querySelector('a')?.getAttribute('href')).toBe(expected.querySelector('a')?.getAttribute('href'));
    expect(doc.querySelector('strong')?.textContent).toBe('after');
    expect(doc.textContent?.slice(start.length).trim()).toBe(expected.textContent?.trim());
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
      expect(doc.textContent).toContain(tail);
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
      expect(doc.querySelector('svg, code'), source).toBeNull();
      expect(doc.textContent).toContain('<rect');
      expect(doc.querySelector(selector)?.textContent, source).toContain('after');
      expect(doc.textContent).toContain('CURSOR');
    }
  });

  it.each(['-', '1.'])('recovers the next %s item after a nested SVG on a continuation line', (marker) => {
    const engine = createStream();
    const prefix = `${marker} first\n   ${start}<svg><circle r="2"/>`;
    const pending = parse(engine.makeHtml(prefix));
    expect(pending.textContent).not.toContain('CURSOR');
    const doc = parse(engine.makeHtml(`${prefix}\n${marker} **next**`));
    expect(doc.querySelector('svg > svg > circle')).toBeNull();
    expect(doc.querySelector('li strong')?.textContent).toBe('next');
    expect(doc.textContent).toContain('<circle r="2"/>');
    expect(doc.textContent).toContain('CURSOR');
  });

  it('resumes streaming after a recovered drawing and respects the next unclosed root', () => {
    const engine = createStream();
    const prefix = `${start}<svg/>\n\n**after**\n\n${start}`;
    const pending = parse(engine.makeHtml(prefix));
    expect(pending.querySelectorAll('svg rect')).toHaveLength(1);
    expect(pending.querySelector('strong')?.textContent).toBe('after');
    expect(pending.textContent).not.toMatch(/CURSOR|<\/svg>/);
    const complete = parse(engine.makeHtml(`${prefix}</svg>`));
    expect(complete.querySelectorAll('svg rect')).toHaveLength(1);
    expect(complete.textContent).toContain('CURSOR');
  });

  it.each(['', 'CURSOR'])('only completes the drawing at the stream tail (cursor: %s)', (flowSessionCursor) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true, flowSessionCursor } } });
    const drawing = '<svg width="100" height="100">\n<path d="M0 0 L10 10" stroke="blue"/>';
    for (const source of [drawing, `前文 ${drawing}\n\n后续正常段落`]) {
      for (const html of [engine.makeHtml(source), engine.makeHtml(source, 'string', true)]) {
        const doc = parse(html);
        expect(doc.querySelector('code')).toBeNull();
        if (source === drawing) {
          expect(doc.querySelector('svg path')?.getAttribute('stroke')).toBe('blue');
        } else {
          expect(doc.querySelector('svg')).toBeNull();
          expect(doc.textContent).toContain(drawing);
          expect(doc.querySelector('p:last-child')?.textContent).toContain('后续正常段落');
        }
      }
    }
  });

  it.each(['', 'CURSOR'])('preserves an unfinished opening tag as text on stop (cursor: %s)', (flowSessionCursor) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true, flowSessionCursor } } });
    const fragment = '表格 | <svg width="10"';
    for (const html of [engine.makeHtml(fragment), engine.makeHtml(fragment, 'string', true)]) {
      const doc = parse(html);
      expect(doc.textContent?.trim()).toBe(fragment);
      expect(doc.querySelector('svg,code')).toBeNull();
    }
    expect(parse(engine.makeHtml(`${fragment}><rect/>`)).querySelector('svg rect')).not.toBeNull();
  });

  it('keeps the paragraph and next drawing after a partial root', () => {
    const source = '表格 | <svg width="10"';
    const engine = createStream();
    for (const tail of ['', `\n\n${start}</svg>`]) {
      const doc = parse(engine.makeHtml(`${source}\n\n## after${tail}`));
      expect(doc.querySelector('p')?.textContent).toContain(source);
      expect(doc.querySelector('h2')?.textContent).toContain('after');
      expect(!!doc.querySelector('svg rect')).toBe(!!tail);
    }
  });

  it('does not treat a blank line inside a pending attribute as Markdown', () => {
    const engine = createStream();
    const source = '<svg aria-label="one\n\ntwo';
    expect(parse(engine.makeHtml(source)).querySelector('svg')).toBeNull();
    expect(parse(engine.makeHtml(`${source}"\n\nwidth="10"><rect/>`)).querySelector('svg rect')).not.toBeNull();
  });

  it.each([
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ])('distinguishes stream preview (%s) from explicit selfClosing (%s)', (flowSessionContext, selfClosing) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext }, syntax: { svg: { selfClosing } } } });
    const pending = parse(engine.makeHtml(start));
    expect(!!pending.querySelector('svg rect')).toBe(flowSessionContext || selfClosing);
    if (!flowSessionContext && !selfClosing) expect(pending.textContent?.trim()).toBe(start);

    const source = `${start}<script>const x = "</svg>"</script><image href="https://example.org/"/>`;
    const doc = parse(engine.makeHtml(`${source}\n\n## after\n\n${start}</svg>`));
    expect(doc.querySelectorAll('svg rect')).toHaveLength(selfClosing ? 2 : 1);
    expect(doc.querySelector('script,image[href],code')).toBeNull();
    expect(doc.textContent?.includes(source)).toBe(!selfClosing);
    expect(doc.querySelector('h2')?.textContent).toContain('after');

    const partial = '前文 <svg width="10"';
    for (const tail of ['', '\n\n后续正文']) {
      const fragment = parse(engine.makeHtml(partial + tail));
      expect(fragment.querySelector('svg')).toBeNull();
      expect(fragment.textContent).toContain(partial);
    }
    const code = parse(engine.makeHtml(`\`${start}\`\n\n~~~html\n${start}\n~~~`));
    expect(code.querySelector('svg')).toBeNull();
    expect(code.querySelectorAll('code')).toHaveLength(2);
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
    expect(doc.querySelectorAll('svg rect')).toHaveLength(2);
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
});

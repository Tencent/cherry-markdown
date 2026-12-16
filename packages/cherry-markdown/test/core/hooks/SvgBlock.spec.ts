import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import AiFlowAutoClose from '../../../src/core/hooks/AiFlowAutoClose';
import * as svgRenderer from '../../../src/utils/renderSvgImage';
import type { CherryEngineOptions } from '../../../types/source/cherry';
import CherryStream from '../../../src/CherryStream';
import CherryEngine from '../../../src/index.engine.core';

function preview(stream = false, svg: NonNullable<CherryEngineOptions['syntax']>['svg'] = true, htmlWhiteList = '') {
  const engine = new CherryEngine({
    engine: { syntax: { svg }, global: { flowSessionContext: stream, htmlWhiteList } },
  });
  return (markdown: string) => {
    const container = document.createElement('div');
    container.innerHTML = engine.makeHtml(markdown);
    return container;
  };
}

function imageSource(container: HTMLElement) {
  const src = container.querySelector('img.cherry-svg')?.getAttribute('src');
  expect(src).toMatch(/^data:image\/svg\+xml;base64,/);
  return new TextDecoder().decode(Uint8Array.from(atob(src!.split(',')[1]), (c) => c.charCodeAt(0)));
}

describe('native SVG', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const sample = '<svg viewBox="0 0 80 20">\n  <text>中文 **Hi** $x$ ~</text>\n</svg>';
  it.each([false, true])('preserves text and surrounding markdown (flow=%s)', (flow) => {
    const el = preview(flow)(`前${sample}**后**`);
    expect(imageSource(el)).toContain('<text>中文 **Hi** $x$ ~</text>');
    expect(el.querySelector('strong')?.textContent).toBe('后');
    expect(el.textContent).not.toContain('text>');
  });

  it('handles nested and adjacent SVG, comments and quoted angles', () => {
    const el = preview()('<svg><!-- </svg> --><svg><circle title=">" r="4"/></svg></svg><svg/>');
    expect(el.querySelectorAll('img')).toHaveLength(2);
    expect(imageSource(el)).toContain('<circle');
  });

  it('keeps code literal and respects opt-out', () => {
    const el = preview()(`\`<svg/>\`\n\n\`\`\`html\n${sample}\n\`\`\``);
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<svg/>');
    expect(preview(false, false)(sample).querySelector('img')).toBeNull();
  });

  it('buffers the unfinished graphic and renders it once complete', () => {
    const render = preview(true);
    for (let i = 4; i < sample.length; i++) {
      const el = render(sample.slice(0, i));
      expect(el.querySelector('.cherry-svg-loading'), String(i)).not.toBeNull();
      expect(el.textContent?.trim()).toBe('…');
    }
    expect(imageSource(render(sample))).toContain('中文');
    expect(preview()('<svg><path').textContent?.trim()).toBe('<svg><path');
  });

  it('retains local gradients and strips active and remote content', () => {
    const source = imageSource(
      preview()(
        '<svg onload="x()"><defs><linearGradient id="grad"><stop offset="1"/></linearGradient></defs><rect fill="url(#grad)" stroke="url(https://example.org/a)"/><script>x()</script><foreignObject><div>hidden</div></foreignObject><image href="https://example.org/x"/></svg>',
      ),
    );
    expect(source).toContain('linearGradient');
    expect(source).toContain('url(#grad)');
    expect(source).not.toMatch(/onload|script|foreignObject|hidden|example.org/i);
  });
});

describe('SVG integration', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('leaves the default parser and explicit HTML exclusions intact', () => {
    const input = '<svg><rect width="10"/></svg>';
    expect(new CherryEngine({}).makeHtml(input)).toContain('&lt;rect');
    for (const htmlBlackList of ['svg', 'iframe|svg', '*']) {
      const engine = new CherryEngine({ engine: { syntax: { svg: true }, global: { htmlBlackList } } });
      expect(engine.makeHtml(input)).not.toContain('data:image/svg+xml');
    }
  });

  it('preserves escaped examples, comments and unrelated tags', () => {
    for (const md of ['\\<svg/>', '<!-- <svg/> -->', '<svg-icon/>', '    <svg/>']) {
      expect(preview()(md).querySelector('img.cherry-svg')).toBeNull();
    }
  });

  it('keeps a finished graphic when a second is still streaming', () => {
    const render = preview(true);
    const first = '<svg><text>first</text></svg>';
    const el = render(`${first}\n\n<svg><rect`);
    expect(imageSource(el)).toContain('first');
    expect(el.querySelector('.cherry-svg-loading')).not.toBeNull();
    expect(render(`${first}<svg/>`).querySelectorAll('img.cherry-svg')).toHaveLength(2);
    expect(imageSource(render(first.replace('first', 'second')))).toContain('second');
  });

  it('preserves backticks inside labels while protecting code outside the graphic', () => {
    const result = preview()('`<svg/>` <svg><text>`foo` and ``bar``</text></svg>');
    expect(imageSource(result)).toContain('<text>`foo` and ``bar``</text>');
    expect(result.querySelector('code')?.textContent).toBe('<svg/>');
  });

  it('keeps indented elements after blank lines and ignores comparisons in prose', () => {
    const input = 'a<b\n\n<svg>\n  <g>\n\n    <rect width="8"/>\n    <text>`Hi`</text>\n  </g>\n</svg>';
    const el = preview()(input);
    expect(el.textContent).toContain('a<b');
    const xml = new DOMParser().parseFromString(imageSource(el), 'image/svg+xml');
    expect(xml.querySelector('rect')?.getAttribute('width')).toBe('8');
    expect(imageSource(el)).toContain('<text>`Hi`</text>');
    expect(imageSource(el)).not.toContain('~~C');
  });

  it('preserves compact paths beyond the text cache threshold', () => {
    const path = `M0,0${'L1,2'.repeat(1700)}`;
    const source = imageSource(preview()(`<svg><path d="${path}"/></svg>`));
    expect(source).toContain(path);
    expect(source).not.toContain('bigDataBegin');
  });

  it('renders an XML image with local markers, unicode and entity references', () => {
    const xml = imageSource(
      preview()(
        '<svg viewBox="0 0 80 80"><defs><marker id="arrow" markerWidth="5"><path d="M0 0"/></marker></defs>' +
          '<path marker-end="url(#arrow)"/><text>👍 &amp; &#160; $5 ~T</text></svg>',
      ),
    );
    const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.querySelector('marker')?.getAttribute('markerWidth')).toBe('5');
    expect(doc.querySelector('[marker-end]')?.getAttribute('marker-end')).toBe('url(#arrow)');
    expect(doc.querySelector('text')?.textContent).toBe('👍 & \u00a0 $5 ~T');
  });

  it('does not allow CSS, remote references, embedded images or animation through HTML allowlists', () => {
    const el = preview(
      false,
      true,
      'style|image|use|animate',
    )(
      '<svg><style>text{color:red}</style><use href="#x"/><image href="data:image/png,abc"/>' +
        '<animate attributeName="href"/><path marker-end="url(//example.org/a)" clip-path="url(data:text/plain,x)" ' +
        'style="fill:red" stroke="url(&#104;ttps://example.org)" fill="url(#ok)" data-x="1"/></svg>',
    );
    const source = imageSource(el);
    expect(source).toContain('url(#ok)');
    expect(source).not.toMatch(/example.org|data:|style|animate|href|data-x|<use|<image/i);
  });

  it('handles the idle cursor, final snapshot, refresh and next message independently', () => {
    const stream = new CherryStream({
      forceAppend: true,
      engine: { syntax: { svg: true }, global: { flowSessionContext: true, flowSessionCursor: 'default' } },
    });
    const update = vi.spyOn(stream.previewer, 'update').mockImplementation(() => {});
    const refresh = vi.spyOn(stream.previewer, 'refresh').mockImplementation(() => {});
    try {
      const input = '<svg><path d="M';
      stream.setMarkdown('<svg');
      expect(update.mock.lastCall?.[0]).toContain('cherry-svg-loading');
      stream.setMarkdown(input);
      stream.clearFlowSessionCursor();
      expect(update.mock.lastCall?.[0]).toContain('cherry-svg-loading');
      stream.setMarkdown(input, { final: true });
      expect(update.mock.lastCall?.[0]).toContain('&lt;svg&gt;');
      expect(update.mock.lastCall?.[0]).not.toContain('cherry-flow-session-cursor');
      stream.refreshPreviewer();
      expect(refresh.mock.lastCall?.[0]).not.toContain('cherry-svg-loading');
      stream.setMarkdown(input);
      expect(update.mock.lastCall?.[0]).toContain('cherry-svg-loading');
      stream.setMarkdown('<svg><circle r="4"/></svg>', { final: true });
      expect(update.mock.lastCall?.[0]).toContain('cherry-svg');
      expect(stream.getMarkdown()).toBe('<svg><circle r="4"/></svg>');
    } finally {
      stream.destroy();
    }
  });
});

describe('protected SVG ranges', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps large images out of Markdown auto-completion across snapshots', () => {
    const parse = preview(true);
    const link = vi.spyOn(AiFlowAutoClose.prototype, 'dealLink');
    const media = vi.spyOn(AiFlowAutoClose.prototype, 'dealMedia');
    const convert = vi.spyOn(svgRenderer, 'renderSvgImage');
    const body = '<circle cx="12" cy="12" r="3" fill="red"/>\n'.repeat(1000);
    const svg = `<svg>${body}</svg>`;
    for (const suffix of ['', 'A', 'AB', 'ABC']) {
      const el = parse(`${svg}\n\n${suffix}`);
      expect(el.querySelector('img')?.src.length).toBeGreaterThan(body.length);
    }
    expect(convert).toHaveBeenCalledTimes(1);
    for (const spy of [link, media]) {
      expect(spy).toHaveBeenCalledTimes(4);
      for (const [text] of spy.mock.calls) {
        expect(text).not.toMatch(/base64|<circle/);
        expect(text.length).toBeLessThan(100);
      }
    }
  });

  it('reuses all 12 graphics, drops stale entries and isolates instances', () => {
    const convert = vi.spyOn(svgRenderer, 'renderSvgImage');
    const parse = preview(true);
    const doc = Array.from({ length: 12 }, (_, i) => `<svg><text>${i}</text></svg>`).join('\n');
    parse(doc);
    parse(`${doc}\n\nmore`);
    expect(convert).toHaveBeenCalledTimes(12);
    parse('new message');
    parse(doc);
    expect(convert).toHaveBeenCalledTimes(24);
    preview()(doc);
    expect(convert).toHaveBeenCalledTimes(36);
  });

  it('counts source lines and keeps stable, readable anchors', () => {
    const parse = preview();
    const svg = '<svg>\n<rect/>\n</svg>';
    expect(parse(svg).querySelector('p')?.dataset.lines).toBe('3');
    expect(parse(`a${svg}b`).querySelector('p')?.dataset.lines).toBe('3');
    expect(parse(`# Diagram ${svg}`).querySelector('h1')?.id).toBe('diagram');
  });

  it.each([
    '[label](page "<svg/>")',
    '![diagram <svg/>](icon.png)',
    '<pre><code><svg/></code></pre>',
    '$$<svg/>$$',
    '$<svg/>$',
    '\\(<svg/>\\)',
    '\\[<svg/>\\]',
    '```html\n<svg/>\n```',
    '`<svg/>`',
    '    <svg/>',
    '<!-- <svg/> -->',
    '<span title="<svg/>">example</span>',
  ])('leaves outer syntax unchanged: %s', (source) => {
    expect(preview()(source).innerHTML).toBe(preview(false, false)(source).innerHTML);
  });

  it('preserves quoted labels and literal fences and indentation inside graphics', () => {
    const quoted = preview()('> <svg>\n> <text>\n> hello\n> </text>\n> </svg>');
    expect(quoted.querySelector('blockquote img')).not.toBeNull();
    expect(imageSource(quoted)).toContain('<text>\nhello\n</text>');
    const raw = '<svg><text>\n```js\nhello\n```\n\n    label\n    </text></svg>';
    const xml = imageSource(preview()(raw));
    expect(xml).toContain('```js\nhello\n```');
    expect(xml).toContain('    label');
    expect(xml).not.toContain('~~C');
  });

  it('uses sanitized title text for alt and never creates markup from the title', () => {
    const el = preview()('<svg><title>A &amp; B &quot; &lt;b&gt;</title><path/></svg>');
    expect(el.querySelector('img')?.alt).toBe('A & B " <b>');
    expect(el.querySelector('b')).toBeNull();
  });

  it.each(['img', 'svg', 'svg|img', '*'])('respects %s without leaking an encoded image', (htmlBlackList) => {
    const e = new CherryEngine({ engine: { syntax: { svg: true }, global: { htmlBlackList } } });
    const output = e.makeHtml('<svg><text>![logo](icon.png)</text></svg>');
    expect(output).not.toMatch(/data:image|<img|<svg|~~C/);
    expect(output).toContain('&lt;svg&gt;');
  });

  it('treats a truncated graphic as text, even when it contains Markdown', () => {
    const text = '<svg><text>**hello** [link](page) ![logo](icon.png) `code`';
    const el = preview()(text);
    expect(el.textContent?.trim()).toBe(text);
    expect(el.querySelector('img, a, strong, code, svg')).toBeNull();
  });

  it.each([
    '<svg width="8193"/>',
    '<svg height="999999px"/>',
    `<svg>${'<g>'.repeat(65)}${'</g>'.repeat(65)}</svg>`,
    `<svg>${'<rect/>'.repeat(4096)}</svg>`,
    `<svg><path d="${'M0,0'.repeat(16385)}"/></svg>`,
    `<svg><text>${'a'.repeat(262144)}</text></svg>`,
  ])('limits excessive SVG input %# and preserves following content', (source) => {
    const el = preview()(`${source}\n\n**after**`);
    expect(el.querySelector('.cherry-svg-error')).not.toBeNull();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('strong')?.textContent).toBe('after');
  });

  it('applies per-document limits without poisoning later snapshots', () => {
    const render = preview(true);
    const el = render('<svg/>'.repeat(129));
    expect(el.querySelectorAll('img')).toHaveLength(128);
    expect(el.querySelectorAll('.cherry-svg-error')).toHaveLength(1);
    expect(render('<svg/>').querySelector('img')).not.toBeNull();
  });

  it('does not replace SVG in YAML front matter', () => {
    const md = '---\ntitle: "<svg/>"\n---\n\nbody';
    expect(preview()(md).innerHTML).toBe(preview(false, false)(md).innerHTML);
  });
});

describe('SVG options and static image output', () => {
  afterEach(() => vi.restoreAllMocks());

  it('supports object options without enabling completion in regular preview', () => {
    const render = preview(false, {});
    expect(render('<svg><circle').textContent?.trim()).toBe('<svg><circle');
    expect(imageSource(render('<svg><circle/></svg>'))).toContain('<circle');
    expect(preview(false, { selfClosing: true })('<svg').querySelector('.cherry-svg-loading')).not.toBeNull();
  });

  it('passes only the unfinished body to the renderer and refreshes the placeholder', () => {
    const selfClosingRender = vi.fn((body: string) => `<span class="progress">${body.length} ~D</span>`);
    const render = preview(true, { selfClosing: false, selfClosingRender });
    expect(render('<svg width="').querySelector('.progress')?.textContent).toBe('0 ~D');
    const body = '<text>$5 ~ ok</text>';
    const start = '<svg title="a > b">';
    for (const tail of ['', '</s', '</sv', '</svg']) {
      const el = render(start + body + tail);
      expect(selfClosingRender).toHaveBeenLastCalledWith(body);
      expect(el.querySelector('.progress')?.textContent).toBe(`${body.length} ~D`);
    }
    expect(render(`${start + body}</svg>`).querySelector('img')).not.toBeNull();
    expect(selfClosingRender).toHaveBeenCalledTimes(5);
  });

  it('uses the normal HTML sanitizer for custom placeholders and falls back on empty output', () => {
    const render = preview(false, { selfClosing: true, selfClosingRender: () => '<span onclick="noop()">wait</span>' });
    const el = render('<svg><text>');
    expect(el.querySelector('span')?.textContent).toBe('wait');
    expect(el.querySelector('[onclick]')).toBeNull();
    const fallback = preview(true, { selfClosingRender: () => '' });
    expect(fallback('<svg>').querySelector('.cherry-svg-loading')).not.toBeNull();
  });

  it('finishes even explicit SVG placeholders on cancellation and resumes on the next snapshot', () => {
    const stream = new CherryStream({
      forceAppend: true,
      engine: { syntax: { svg: { selfClosing: true, selfClosingRender: () => '<span>Waiting</span>' } } },
    });
    try {
      const update = vi.spyOn(stream.previewer, 'update').mockImplementation(() => {});
      stream.setMarkdown('<svg>');
      expect(update.mock.lastCall?.[0]).toContain('Waiting');
      stream.setMarkdown('<svg>', { final: true });
      expect(update.mock.lastCall?.[0]).toContain('&lt;svg&gt;');
      stream.setMarkdown('<svg>');
      expect(update.mock.lastCall?.[0]).toContain('Waiting');
    } finally {
      stream.destroy();
    }
  });

  it('checks the blocklist and source budget before calling a renderer', () => {
    const selfClosingRender = vi.fn(() => '<span>wait</span>');
    const blocked = new CherryEngine({
      engine: { syntax: { svg: { selfClosing: true, selfClosingRender } }, global: { htmlBlackList: 'svg' } },
    });
    expect(blocked.makeHtml('<svg>')).toContain('&lt;svg&gt;');
    const render = preview(true, { selfClosingRender });
    expect(render(`<svg>${'x'.repeat(262144)}`).querySelector('.cherry-svg-error')).not.toBeNull();
    expect(selfClosingRender).not.toHaveBeenCalled();
  });

  it('only decodes repeated graphics on a cache miss', () => {
    const engine = new CherryEngine({ engine: { syntax: { svg: {} } } });
    const decode = vi.spyOn(engine, '$decodeReservedKeywords');
    const svg = '<svg><text>~ $</text></svg>';
    engine.makeHtml(svg + svg);
    engine.makeHtml(`${svg}\n\nmore`);
    expect(decode.mock.calls.filter(([str]) => str === '<svg><text>~T ~D</text></svg>')).toHaveLength(1);
  });

  it('keeps a thousand sibling elements and valid XML without building a source DOM', () => {
    const graphic = `<svg viewBox="0 0 1000 10">${'<circle r="3" fill="#aba"/>'.repeat(1000)}</svg>`;
    const xml = svgRenderer.renderSvgImage(graphic);
    const el = document.createElement('div');
    el.innerHTML = xml;
    const doc = new DOMParser().parseFromString(imageSource(el), 'image/svg+xml');
    expect(doc.documentElement.getAttribute('viewBox')).toBe('0 0 1000 10');
    expect(doc.documentElement.children).toHaveLength(1000);
  });

  it('rebuilds only static elements and escapes entity and CDATA content once', () => {
    const el = preview()(
      '<svg xmlns="other"><g id="a&amp;b&quot;c"><text><![CDATA[<tag>&]]></text>' +
        '<unknown><rect/></unknown><circle fill="url(#local)" stroke="none"/></g></svg>',
    );
    const doc = new DOMParser().parseFromString(imageSource(el), 'image/svg+xml');
    expect(doc.documentElement.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(doc.querySelector('g')?.id).toBe('a&b"c');
    expect(doc.querySelector('text')?.textContent).toBe('<tag>&');
    expect(doc.querySelector('rect, unknown, tag')).toBeNull();
    expect(doc.querySelector('circle')?.getAttribute('fill')).toBe('url(#local)');
  });
});

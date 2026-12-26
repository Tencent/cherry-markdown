import { describe, expect, it } from 'vite-plus/test';
import { createPreviewer } from '../../helpers/previewer';
import CherryEngine from '../../../src/index.engine.core';

describe('blank lines next to wrapped SVG', () => {
  const svg = '<svg width="100" height="100"><circle cx="50" cy="50" r="40" fill="green"/></svg>';
  const container = '<div align="center">';
  function render(s: string, flow = true) {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: flow } } });
    const template = document.createElement('template');
    template.innerHTML = engine.makeHtml(s);
    return template.content;
  }
  for (const left of ['\n', '\n\n', '\n  \n', '\n\n\n\n']) {
    for (const right of ['\n', '\n\n', '\n  \n', '\n\n\n\n']) {
      it(`preserves alignment and line count for ${JSON.stringify([left, right])}`, () => {
        const s = container + left + svg + right + '</div>';
        for (const flow of [false, true]) {
          const doc = render(s, flow);
          expect(doc.querySelectorAll('[align=center] svg circle')).toHaveLength(1);
          expect(doc.firstElementChild?.getAttribute('data-lines')).toBe(String(s.split('\n').length));
        }
      });
    }
  }
  it('keeps two drawings inside and the following heading outside', () => {
    const doc = render([container, svg, svg, '</div>', '## after'].join('\n\n'));
    expect(doc.querySelectorAll('[align=center] svg')).toHaveLength(2);
    expect(doc.querySelector('[align=center] h2')).toBeNull();
    expect(doc.querySelector('h2')?.textContent).toBe('after');
  });
  it('keeps an independent drawing outside a closed container', () => {
    const doc = render(container + 'text</div>\n\n' + svg);
    expect(doc.querySelector('[align=center] svg')).toBeNull();
    expect(doc.querySelector('svg')).not.toBeNull();
  });
  it('keeps a heading inside an open HTML container', () => {
    const doc = render(container + '\n\n' + svg + '\n\n## after');
    expect(doc.querySelector('[align=center] svg')).not.toBeNull();
    expect(doc.querySelector('[align=center] h2')).not.toBeNull();
    expect(doc.querySelector('h2')?.textContent).toBe('after');
  });

  it('keeps the first circle inside its container as the closing tags arrive', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const { previewer, previewerDom } = createPreviewer();
    const source = [container, svg, '</div>'].join('\n\n');
    for (let end = 1; end <= source.length; end++) {
      const frame = source.slice(0, end);
      previewer.update(engine.makeHtml(frame));
      if (frame.includes('/>')) {
        expect(previewerDom.querySelectorAll('[align=center] svg circle')).toHaveLength(1);
      }
    }
  });

  it.each(['<!-- <div> -->', '```html\n<div>\n```', '`<div>`'])('ignores a container in %s', (prefix) => {
    const doc = render(prefix + '\n\n' + svg);
    expect(doc.querySelector('div[data-sign]:not([data-type]) > svg')).not.toBeNull();
  });
});

describe('pending closing tag after SVG', () => {
  const svg = '<svg width="100" height="100"><circle cx="50" cy="50" r="40" fill="green"/></svg>';
  const start = '<div align="center">\n' + svg;
  const engine = (flowSessionContext = true, flowSessionCursor = '') =>
    new CherryEngine({ engine: { global: { flowSessionContext, flowSessionCursor } } });
  it.each(['', '\n', '\n  ', '\r\n', '\n\n'])('does not render a closing prefix with gap %j', (gap) => {
    const md = engine();
    const { previewer, previewerDom } = createPreviewer();
    for (const tail of ['<', '</', '</d', '</di', '</div', '</div>', '</div>正文']) {
      previewer.update(md.makeHtml(start + gap + tail));
      expect(previewerDom.querySelectorAll('[align=center] svg circle')).toHaveLength(1);
      expect(previewerDom.textContent?.trim()).toBe(tail.endsWith('正文') ? '正文' : '');
    }
  });
  it('keeps static input, mismatches, ordinary text and code intact', () => {
    expect(engine(false).makeHtml(start + '\n</di')).toContain('&lt;/di');
    const md = engine();
    expect(md.makeHtml('<div>literal </svg>\n</di')).toContain('&lt;/di');
    expect(md.makeHtml(start + '\n</span')).toContain('&lt;/span');
    expect(md.makeHtml(start + '\n1 < 2')).toContain('1 &lt; 2');
    expect(md.makeHtml(start + '\n<')).not.toContain('&lt;');
    expect(md.makeHtml(start + '\n< 5')).toContain('&lt; 5');
    expect(md.makeHtml('```html\n' + start + '\n</di\n```')).toContain('&lt;/di');
  });
  it.each(['\n\n', '\n  \n', '\n\n\n\n'])('keeps blank-line SVG stable with %j', (gap) => {
    const md = engine();
    const source = '<div align="center">' + gap + svg + gap;
    for (const tail of ['<', '</', '</d', '</di', '</div', '</div>']) {
      const doc = document.createElement('div');
      doc.innerHTML = md.makeHtml(source + tail);
      expect(doc.querySelector('[align=center] svg circle')).not.toBeNull();
      expect(doc.textContent?.trim()).toBe('');
    }
  });
  it('leaves a partial tag visible in an unclosed code fence', () => {
    const code = '<div>\n\n```html\n' + svg + '\n</di';
    expect(engine().makeHtml(code)).toContain('&lt;/di');
  });
  it('handles the optional flow cursor and resumes normal text', () => {
    const md = engine(true, '<i>cursor</i>');
    expect(md.makeHtml(start + '\n</d')).not.toContain('&lt;/d');
    expect(md.makeHtml(start + '\n</div>\n\nafter')).toContain('after');
  });
  it('only matches the innermost open container and ignores case', () => {
    const md = engine();
    const nested = '<div><SECTION>\n' + svg;
    expect(md.makeHtml(nested + '\n</SeC')).not.toContain('&lt;/SeC');
    expect(md.makeHtml(nested + '\n</di')).toContain('&lt;/di');
  });
});

describe('multiline SVG opening tag', () => {
  const source =
    '<svg\n  width="40"\n  height="20"\n  viewBox="0 0 40 20"\n>\n  <rect width="40" height="20" fill="green"/>\n</svg>';
  it.each([false, true])('preserves the drawing, not just its viewport (flow=%s)', (flowSessionContext) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext } } });
    const doc = document.createElement('div');
    doc.innerHTML = engine.makeHtml(source + '\n\n## After');
    expect(doc.querySelectorAll('svg[width="40"][height="20"] > rect[fill="green"]')).toHaveLength(1);
    expect(doc.textContent).not.toContain('<rect');
    expect(doc.querySelector('h2')?.textContent).toBe('After');
  });
  it('keeps a completed shape visible while the closing tag streams', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const { previewer, previewerDom } = createPreviewer();
    for (let i = 1; i <= source.length; i++) {
      previewer.update(engine.makeHtml(source.slice(0, i)));
      if (i >= source.indexOf('/>') + 2) {
        expect(previewerDom.querySelectorAll('svg rect[fill="green"]'), 'frame ' + i).toHaveLength(1);
        expect(previewerDom.textContent?.trim()).toBe('');
      }
    }
  });
  it('does not split mixed-case SVG or consume markup following fenced examples', () => {
    const md = new CherryEngine({});
    const doc = document.createElement('div');
    const image = source.replace('<svg\n', '<SvG data-tip="x>y"\n').replace('</svg>', '</SvG>');
    doc.innerHTML = md.makeHtml('```html\n' + image + '\n```\n\n' + image + '\n\n<div>**raw**</div>');
    expect(doc.querySelectorAll('svg rect')).toHaveLength(1);
    expect(doc.querySelector('code')?.textContent).toContain('<SvG');
    expect(doc.textContent).toContain('**raw**');
  });
});

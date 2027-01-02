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
  it.each(['aside', 'footer', 'figcaption', 'blockquote'])('keeps a drawing inside %s', (name) => {
    const source = ['<' + name + ' data-note="a>b">', svg, '</' + name + '>'].join('\n\n');
    for (const flow of [false, true]) {
      expect(render(source, flow).querySelector(name + ' svg circle')).not.toBeNull();
    }
  });

  it('tracks mixed-case tags and stops at the matching closing tag', () => {
    const source = ['<DIV align="center">', '', svg, '', '</dIv>', '', svg].join('\n');
    for (const flow of [false, true]) {
      const doc = render(source, flow);
      expect(doc.querySelectorAll('[align=center] svg')).toHaveLength(1);
      expect(doc.querySelectorAll('svg')).toHaveLength(2);
    }
  });

  it('accounts for blank lines between consecutive drawings', () => {
    const source = [container, svg, svg, '</div>'].join('\n\n\n');
    const doc = render(source);
    expect(doc.querySelectorAll('[align=center] svg')).toHaveLength(2);
    expect(doc.firstElementChild?.getAttribute('data-lines')).toBe(String(source.split('\n').length));
  });

  it.each([
    ['- A\n' + svg + '\n- B', 'li svg', 'ul', 2],
    ['> Quote\n' + svg, 'blockquote svg', 'blockquote', 1],
    [svg + '\n---', 'h2 svg', 'hr', 1],
  ] as const)('keeps the Markdown block boundary in %s', (body, excluded, selector, count) => {
    for (const flow of [false, true]) {
      const doc = render([container, body, '</div>'].join('\n'), flow);
      expect(doc.querySelectorAll('svg circle')).toHaveLength(1);
      expect(doc.querySelector(excluded)).toBeNull();
      expect(doc.querySelectorAll(selector)).toHaveLength(count);
    }
  });

  it.each([
    [container + svg, '', '</div>'],
    [container, svg + svg, '</div>'],
    [container + svg + svg, '', '</div>'],
    [container, svg + '\n\n' + svg, '</div>'],
  ])('counts shared source lines once in %s %s', (...parts) => {
    const block = parts.join('\n');
    for (const flow of [false, true]) {
      const doc = render(block + '\n\n## Next', flow);
      expect(doc.querySelectorAll('[align=center] svg')).toHaveLength(block.split('<svg').length - 1);
      expect(doc.firstElementChild?.getAttribute('data-lines')).toBe(String(block.split('\n').length));
      expect(doc.lastElementChild?.textContent).toBe('Next');
    }
  });

  it.each([
    ['\\<div>', '', ''],
    ['<div>', 'div|aside', 'div'],
    ['<div>', '*', ''],
    ['<custom-box>', '', 'custom-box'],
  ])('does not turn %s into a layout container when disabled or escaped', (tag, htmlBlackList, htmlWhiteList) => {
    const engine = new CherryEngine({ engine: { global: { htmlBlackList, htmlWhiteList } } });
    const template = document.createElement('template');
    template.innerHTML = engine.makeHtml(tag + '\n\n' + svg);
    expect(template.content.querySelector('div[data-sign]:not([data-type]) > svg')).not.toBeNull();
  });

  it('handles separate containers after skipping previous drawings', () => {
    const source = ['<div>', svg, '</div>', '<aside>', svg, '</aside>'].join('\n\n');
    const doc = render(source);
    expect(doc.querySelector('aside svg')).not.toBeNull();
    expect(doc.querySelectorAll('svg')).toHaveLength(2);
  });

  it('leaves paragraph boundaries to the details hook', () => {
    const doc = render('<details open>\n<summary>Title</summary>\n\n' + svg + '\n\n</details>');
    expect(doc.querySelector('details svg circle')).not.toBeNull();
    expect(doc.querySelector('details p svg')).toBeNull();
  });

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
  it('does not move a subsequent heading inside a partial container', () => {
    const doc = render(container + '\n\n' + svg + '\n\n## after');
    expect(doc.querySelector('[align=center] svg')).not.toBeNull();
    expect(doc.querySelector('[align=center] h2')).toBeNull();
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

  it.each(['\n', '\n  ', '\n\t', '\n\n', '\n  \n  '])('counts source lines and respects classicBr for %j', (gap) => {
    const block = `${container}${(gap + svg).repeat(3)}\n</div>`;
    for (const classicBr of [true, false]) {
      for (const flowSessionContext of [true, false]) {
        const engine = new CherryEngine({ engine: { global: { classicBr, flowSessionContext } } });
        const template = document.createElement('template');
        template.innerHTML = engine.makeHtml(`${block}\n\n## Next`);
        const doc = template.content;
        expect(doc.firstElementChild?.getAttribute('data-lines')).toBe(String(block.split('\n').length));
        expect(doc.querySelectorAll('[align=center] svg')).toHaveLength(3);
        const adjacent = classicBr ? 'svg + svg' : 'svg + br + svg';
        expect(doc.querySelectorAll(`[align=center] ${adjacent}`)).toHaveLength(2);
        expect(doc.lastElementChild?.textContent).toBe('Next');
      }
    }
  });

  it('does not add line breaks between same-line drawings', () => {
    const doc = render(`${container}${svg}${svg}</div>`);
    expect(doc.querySelectorAll('[align=center] svg + svg')).toHaveLength(1);
    expect(doc.firstElementChild?.getAttribute('data-lines')).toBe('1');
  });
});

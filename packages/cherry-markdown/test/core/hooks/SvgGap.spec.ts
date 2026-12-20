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
});

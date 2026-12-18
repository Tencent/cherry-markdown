import { describe, expect, it } from 'vite-plus/test';
import CherryEngine from '../../../src/index.engine.core';

describe('fenced SVG examples', () => {
  const icon = '<svg width="20"><circle r="4"/></svg>';
  const createRenderer = (stream = true) => {
    const engine = new CherryEngine({
      engine: { global: { flowSessionContext: stream, flowSessionCursor: 'CURSOR' } },
    });
    const root = document.createElement('div');
    return (source: string) => {
      root.innerHTML = engine.makeHtml(source);
      return root;
    };
  };

  it('preserves cursor placement with formatting and hides it on final render', () => {
    const render = createRenderer();
    expect(render('~~old~~').querySelector('del')?.textContent).toBe('oldCURSOR');
    const bold = render('**done**');
    expect(bold.querySelector('strong')?.textContent).toBe('done');
    expect(bold.textContent).toContain('doneCURSOR');
    const engine = new CherryEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: 'CURSOR' } },
    });
    expect(engine.makeHtml('~~~html\n<svg>\n~~~\n\ndone', 'string', true)).not.toContain('CURSOR');
  });

  for (const fence of ['~~~', '```']) {
    it.each(['> ', '> > ', '> - '])(`keeps a quoted ${fence} intact as the stream closes in %s`, (prefix) => {
      const render = createRenderer();
      const indent = prefix.replace('- ', '  ');
      const start = `${prefix}${fence}html\n${indent}`;
      const source = `${start}${icon}\n${indent}${fence}`;
      expect(render(source.slice(0, -1)).querySelector('blockquote pre')).not.toBeNull();
      for (const suffix of ['', '  \n\n', fence[0]]) {
        const root = render(source + suffix);
        expect(root.querySelector('blockquote pre')?.textContent?.trim()).toBe(`${icon}CURSOR`);
        expect(root.querySelector('svg')).toBeNull();
        expect(root.textContent).not.toContain(fence);
      }
      const staticRoot = createRenderer(false)(source.replace(icon, '> example'));
      expect(staticRoot.querySelector('blockquote pre')?.textContent?.trim()).toBe('> example');
      expect(render(`${source}\n\nafter`).textContent).toContain('afterCURSOR');
    });

    it.each(['- ', '1. '])(`keeps ${fence} in a %s list and resumes Markdown`, (marker) => {
      const indent = ' '.repeat(marker.length);
      const start = `${marker}${fence}html\n${indent}`;
      const source = `${start}${icon}\n${indent}${fence}`;
      const render = createRenderer();
      const partial = render(`${start}<svg><circle/>`);
      expect(partial.querySelector('svg')).toBeNull();
      expect(partial.querySelector('li pre')).not.toBeNull();
      for (const draw of [render, createRenderer(false)]) {
        const root = draw(`${source}\n\n<svg><rect/></svg>\n\n**after**`);
        expect(root.querySelector('li > [data-type="codeBlock"] pre')?.textContent).toContain(icon);
        expect(root.querySelectorAll('svg')).toHaveLength(1);
        expect(root.querySelector('svg rect')).not.toBeNull();
        expect(root.querySelector('strong')?.textContent).toContain('after');
      }
    });

    it('keeps the following item outside a fenced example', () => {
      const render = createRenderer();
      const source = `- first\n- ${fence}html\n  ${icon}\n  ${fence}\n- last`;
      const root = render(source);
      expect(root.querySelectorAll('li')).toHaveLength(3);
      expect(root.querySelector('li:nth-child(2) pre')?.textContent).toContain(icon);
      expect(root.querySelector('li:last-child')?.textContent).toContain('last');
    });

    it(`ignores incomplete examples in ${fence} when deciding cursor visibility`, () => {
      const render = createRenderer();
      const prefix = `${fence}html\n<svg><text>ABC\n${fence}\n\n`;
      expect(render(`${prefix}after`).textContent).toContain('afterCURSOR');
      const drawing = `${prefix}<svg><svg><rect/>`;
      const pending = render(drawing);
      expect(pending.querySelector('svg svg rect')).not.toBeNull();
      expect(pending.textContent).not.toContain('CURSOR');
      expect(render(`${drawing}</svg></svg>\n\ndone`).textContent).toContain('doneCURSOR');
    });
  }
});

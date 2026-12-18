import { describe, expect, it } from 'vite-plus/test';
import CherryEngine from '../../../src/index.engine.core';

function render(source: string, stream = false) {
  const engine = new CherryEngine({ engine: { global: { flowSessionContext: stream } } });
  const root = document.createElement('div');
  root.innerHTML = engine.makeHtml(source);
  return root;
}

describe('SVG source preservation', () => {
  it.each([false, true])('keeps long attributes and paths before sanitizing (stream: %s)', (stream) => {
    const tip = 'a'.repeat(10000);
    const d = `M0,0${'L1,2'.repeat(1800)}`;
    const start = `<svg data-tip="${tip}" onclick="noop()"><path d="${d}"/>`;
    const doc = render(stream ? start : `${start}</svg>`, stream);
    expect(doc.querySelector('svg')?.getAttribute('data-tip')).toBe(tip);
    expect(doc.querySelector('path')?.getAttribute('d')).toBe(d);
    expect(doc.querySelector('[onclick]')).toBeNull();
    expect(doc.textContent).not.toContain('bigDataBegin');
  });

  it('retains a completed shape when a long path is still arriving', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const root = document.createElement('div');
    const prefix = `<svg>\n<rect width="20"/>\n<path d="M0,0${'L1,2'.repeat(1800)}`;
    for (const tail of ['', '"/>', '"/></svg>']) {
      root.innerHTML = engine.makeHtml(prefix + tail);
      expect(root.querySelector('rect')).not.toBeNull();
      expect(!!root.querySelector('path')).toBe(!!tail);
    }
  });

  it.each([false, true])('keeps formula delimiters inside SVG, parses math outside (stream: %s)', (stream) => {
    const doc = render(`$y$\n\n<svg><text>$x$</text><text>$$z$$</text>${stream ? '' : '</svg>'}`, stream);
    expect([...doc.querySelectorAll('svg text')].map((n) => n.textContent)).toEqual(['$x$', '$$z$$']);
    expect(doc.innerHTML).toContain('data-formula-source');
  });
});

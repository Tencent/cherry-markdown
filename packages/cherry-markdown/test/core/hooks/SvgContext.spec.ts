import { describe, expect, it } from 'vite-plus/test';
import CherryEngine from '../../../src/index.engine.core';

function render(source: string, stream = false) {
  const engine = new CherryEngine({ engine: { global: { flowSessionContext: stream } } });
  const root = document.createElement('div');
  root.innerHTML = engine.makeHtml(source);
  return root;
}

describe('SVG in Markdown structures', () => {
  const icon = '<svg width="14" height="14"><rect width="14" height="14" fill="orange"/></svg>';
  it.each([false, true])('keeps indented icons in the same list item (stream: %s)', (stream) => {
    const doc = render(
      `- 项一\n- 项二 <svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="purple"/></svg>\n  ${icon}\n- 项三`,
      stream,
    );
    expect(doc.querySelectorAll('ul')).toHaveLength(1);
    expect(doc.querySelectorAll('li')).toHaveLength(3);
    expect(doc.querySelectorAll('li:nth-child(2) svg')).toHaveLength(2);
  });
  it.each([false, true])('keeps long and multiline drawings in link labels (stream: %s)', (stream) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: stream } } });
    const root = document.createElement('div');
    for (const drawing of ['<svg>\n<svg><path/></svg>\n</svg>', `<svg><path d="M0 0${' L1 1'.repeat(2100)}"/></svg>`]) {
      root.innerHTML = engine.makeHtml(`[start\n${drawing}\nend](https://example.org)`);
      expect(root.querySelector('a[href="https://example.org"] svg path')).not.toBeNull();
      root.innerHTML = engine.makeHtml(`![start\n${drawing}\nend](pic.png)`);
      expect(root.querySelector('svg')).toBeNull();
      expect(root.querySelector('img')?.alt).toContain('<path');
    }
  });

  it('keeps completed shapes while a multiline link is still arriving', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const root = document.createElement('div');
    const prefix = '[start\n<svg>\n<circle/>\n<path d="M0 0';
    for (const tail of ['', '"/>', '"/>\n</svg>', '"/>\n</svg>\nend](url)']) {
      root.innerHTML = engine.makeHtml(prefix + tail);
      expect(root.querySelectorAll('svg circle')).toHaveLength(1);
      expect(!!root.querySelector('svg path')).toBe(!!tail);
    }
    expect(root.querySelector('a svg circle')).not.toBeNull();
  });

  it('keeps an incomplete drawing inside a numbered item', () => {
    const doc = render(`1. icon\n   ${icon.replace('</svg>', '')}`, true);
    expect(doc.querySelector('ol li svg rect')).not.toBeNull();
  });
  it.each(['-', '1.'])('keeps a continuation SVG in its item as the next %s marker arrives', (marker) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const root = document.createElement('div');
    const prefix = `${marker} first <svg><circle/></svg>\n   ${icon.replace('</svg>', '')}`;
    for (const tail of ['', '\n', `\n${marker}`, `\n${marker} next`, `</svg>\n${marker} next`]) {
      root.innerHTML = engine.makeHtml(prefix + tail);
      expect(root.querySelectorAll('ul, ol'), tail).toHaveLength(1);
      const interrupted = tail.startsWith(`\n${marker}`);
      expect(root.querySelectorAll('li:first-child svg'), tail).toHaveLength(interrupted ? 1 : 2);
      if (interrupted) {
        expect(root.querySelector('li:first-child code')?.textContent).toBe(icon.replace('</svg>', ''));
      } else {
        expect(root.querySelector('li:first-child svg rect'), tail).not.toBeNull();
      }
    }
  });

  it('keeps separate diagrams at block level', () => {
    const doc = render(`- item\n\n${icon}`);
    expect(doc.querySelector(':scope > div > svg')).not.toBeNull();
  });
  it('preserves a multiline link label', () => {
    const doc = render(`[开头\n${icon}\n末尾](https://example.org)`);
    expect(doc.querySelector('a[href="https://example.org"] svg rect')).not.toBeNull();
  });
  it('does not render diagrams inside image alt text, link URLs or titles', () => {
    for (const source of [
      '![a\n<svg/>\nb](pic.png)',
      '![<svg/>](pic.png)',
      '[x](https://example.org/<svg/>)',
      '[x](url "<svg/>")',
    ]) {
      const doc = render(source);
      expect(doc.querySelector('svg'), source).toBeNull();
      expect(doc.innerHTML, source).not.toMatch(/~~C/i);
    }
  });
  it('generates stable text-only heading anchors and keeps explicit IDs', () => {
    const doc = render(`## Chart ${icon} title\n\n## Chart <svg/> title\n\n## Chart ${icon} {#custom}`);
    expect([...doc.querySelectorAll('h2')].map((n) => n.id)).toEqual(['chart-title', 'chart-title-2', 'custom']);
    expect(doc.querySelectorAll('h2 svg')).toHaveLength(3);
  });
});

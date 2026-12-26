import { describe, expect, it } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
import { htmlFlows } from '../../src/utils/htmlFlow';
import suites from '../suites/commonmark.spec.json';

describe('CommonMark §4.6 HTML blocks', () => {
  const counts: Record<number, number> = {
    148: 2,
    152: 2,
    167: 2,
    168: 0,
    187: 0,
    188: 2,
    190: 5,
    191: 4,
  };
  for (const item of suites.filter((entry) => entry.section === 'HTML blocks')) {
    it(`preserves raw spans in example ${item.example}`, () => {
      const blocks = htmlFlows(item.markdown);
      expect(blocks).toHaveLength(counts[item.example] ?? 1);
      for (const block of blocks) expect(item.html).toContain(block.raw);
    });
  }

  const render = (source: string, commonMark = true) => {
    const engine = new CherryEngine({ engine: { syntax: { htmlBlock: { commonMark } } } });
    const doc = document.createElement('div');
    doc.innerHTML = engine.makeHtml(source);
    return doc;
  };
  it('keeps raw content through the next blank line even after the closing tag', () => {
    const doc = render('<div>\n**raw**\n</div>\n## raw\n\n## heading');
    expect(doc.querySelector('strong')).toBeNull();
    expect(doc.textContent).toContain('**raw**');
    expect(doc.textContent).toContain('## raw');
    expect(doc.querySelectorAll('h2')).toHaveLength(1);
  });
  it('parses Markdown between blank lines inside the element', () => {
    expect(render('<div class="box">\n\n**body**\n\n</div>').querySelector('.box strong')?.textContent).toBe('body');
  });
  it('supports the legacy opt-out', () => {
    expect(render('<div>\n**body**\n</div>', false).querySelector('strong')?.textContent).toBe('body');
  });
  it('ignores HTML in tilde fences', () => {
    expect(render('~~~html\n<div class="box">\n~~~').querySelector('.box')).toBeNull();
  });
  it('sanitizes SVG and surrounding HTML', () => {
    const doc = render('<div onclick="bad()">\n<svg onload="bad()"><circle/><script>bad()</script></svg>\n</div>');
    expect(doc.querySelector('svg circle')).not.toBeNull();
    expect(doc.querySelector('[onclick], [onload], script')).toBeNull();
  });
});

it('accepts a multiline container without bypassing the blacklist', () => {
  const source = '<div\n align="center">\n<svg><circle/></svg>\n</div>';
  const engine = new CherryEngine({});
  expect(engine.makeHtml(source)).toContain('align="center"');
  const blocked = new CherryEngine({ engine: { global: { htmlBlackList: 'div' } } });
  expect(blocked.makeHtml(source)).toContain('&lt;div');
});

it('keeps drawing through a blank line inside SVG', () => {
  const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
  const doc = document.createElement('div');
  doc.innerHTML = engine.makeHtml('<div>\n<svg width="100">\n\n<circle/>\n</svg>\n</div>');
  expect(doc.querySelector('svg circle')).not.toBeNull();
});

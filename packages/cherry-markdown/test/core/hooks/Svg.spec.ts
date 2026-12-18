import { describe, expect, it } from 'vite-plus/test';
import CherryEngine from '../../../src/index.engine.core';

describe('progressive SVG', () => {
  const start = '<svg><rect width="20" height="10"/>';
  const parse = (html: string) => {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content;
  };

  it('keeps completed shapes at every split of a nested drawing', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true, flowSessionCursor: 'CURSOR' } } });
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
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true, flowSessionCursor: 'CURSOR' } } });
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
});

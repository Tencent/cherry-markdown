import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../src/index.engine.core';
import { createPreviewer } from './helpers/previewer';

describe('preview updates after unclosed inline formatting', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('BUILD_ENV', 'production');
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it.each(['b', 'em', 'strong'])('keeps signed drawing blocks after an unclosed <%s>', (tag) => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const { previewer, previewerDom } = createPreviewer();
    const prefix = `<${tag}>未闭合\n\n<svg width="100" height="100"><rect width="100" height="100" fill="blue"/>`;
    for (const tail of ['', '<circle/>', '<circle/></svg>', '<circle/></svg>\n\n**after**']) {
      previewer.update(engine.makeHtml(prefix + tail));
      expect(previewerDom.querySelector('svg rect')?.getAttribute('fill')).toBe('blue');
      expect(previewerDom.querySelectorAll('svg')).toHaveLength(1);
      expect(previewerDom.querySelectorAll('circle')).toHaveLength(tail ? 1 : 0);
    }
    expect(previewerDom.textContent).toContain('after');
    previewer.update(engine.makeHtml('done'));
    expect(previewerDom.querySelector('svg')).toBeNull();
    expect(previewerDom.textContent).toContain('done');
  });
  it('updates a recovered block after a full refresh without leaving stale children', () => {
    const engine = new CherryEngine({});
    const { previewer, previewerDom } = createPreviewer();
    previewer.refresh(engine.makeHtml('<b><i>before\n\n<svg><rect/></svg>'));
    expect(previewerDom.querySelector(':scope > [data-sign] > svg rect')).not.toBeNull();
    previewer.update(engine.makeHtml('done'));
    expect(previewerDom.querySelector('svg')).toBeNull();
  });

  it('does not duplicate descendants of signed blocks or adopt unrelated unsigned content', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewer.update('<div data-sign="outer"><b><div data-sign="inner">one</div></b></div><b>ignored</b>');
    expect(previewerDom.textContent).toBe('one');
    expect(previewerDom.children).toHaveLength(1);
  });
});

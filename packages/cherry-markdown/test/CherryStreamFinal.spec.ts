import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryStream from '../src/CherryStream';

describe('CherryStream final snapshots', () => {
  let stream: CherryStream;

  afterEach(() => {
    stream.destroy();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('keeps explicit per-syntax completion enabled on final frames', () => {
    stream = new CherryStream({
      forceAppend: true,
      engine: { global: { flowSessionContext: true }, syntax: { fontEmphasis: { selfClosing: true } } },
    });
    stream.setValue('**hello', { final: true });
    expect(stream.getHtml(false)).toContain('<strong>hello</strong>');
    expect(stream.options.engine.global.flowSessionContext).toBe(true);
  });

  it('distinguishes cursor timeout, final and resume for identical text', () => {
    vi.useFakeTimers();
    stream = new CherryStream({
      forceAppend: true,
      engine: { global: { flowSessionContext: true, flowSessionCursor: 'default' } },
    });
    const update = vi.spyOn(stream.previewer, 'update');
    const text = '**hello';
    stream.setMarkdown(text);
    vi.advanceTimersByTime(3000);
    expect(stream.getHtml(false)).toContain('<strong>hello</strong>');
    expect(stream.getHtml(false)).not.toContain('cherry-flow-session-cursor');

    stream.setMarkdown(text, { final: true });
    expect(stream.getHtml(false)).toContain(text);
    stream.setValue(text);
    expect(stream.getHtml(false)).toContain('cherry-flow-session-cursor');
    expect(stream.getHtml(false)).toContain('<strong>hello</strong>');

    update.mockClear();
    stream.setMarkdown(text, { final: true });
    stream.setMarkdown(text, { final: true });
    vi.advanceTimersByTime(3000);
    expect(update).toHaveBeenCalledTimes(1);
    expect(stream.getHtml(false)).not.toContain('cherry-flow-session-cursor');
  });

  it.each(['makeHtml', 'update'] as const)('allows retry after %s fails', (method) => {
    stream = new CherryStream({ forceAppend: true, engine: { global: { flowSessionContext: true } } });
    const text = '[text](page';
    const previous = method === 'makeHtml' ? text : '[previous](page';
    stream.setMarkdown(previous);
    expect(stream.getHtml(false)).toContain('<a ');
    const fail = () => {
      throw new Error('render failed');
    };
    if (method === 'makeHtml') vi.spyOn(stream.engine, 'makeHtml').mockImplementationOnce(fail);
    else vi.spyOn(stream.previewer, 'update').mockImplementationOnce(fail);

    expect(() => stream.setMarkdown(text, { final: true })).toThrow();
    expect(stream.getMarkdown()).toBe(previous);
    stream.setMarkdown(text, { final: true });
    expect(stream.getHtml(false)).toContain(text);
  });
});

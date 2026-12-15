import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryStream from '../src/CherryStream';

describe('CherryStream final snapshots', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps explicit per-syntax completion enabled on final frames', () => {
    const stream = new CherryStream({
      forceAppend: true,
      engine: { global: { flowSessionContext: true }, syntax: { fontEmphasis: { selfClosing: true } } },
    });
    try {
      const update = vi.spyOn(stream.previewer, 'update').mockImplementation(() => {});
      stream.setValue('**hello', { final: true });
      expect(update.mock.lastCall?.[0]).toContain('<strong>hello</strong>');
      expect(stream.options.engine.global.flowSessionContext).toBe(true);
    } finally {
      stream.destroy();
    }
  });

  it('resets stream-only completion on final frames and resumes on new input', () => {
    const stream = new CherryStream({ forceAppend: true, engine: { global: { flowSessionContext: true } } });
    const update = vi.spyOn(stream.previewer, 'update').mockImplementation(() => {});
    try {
      for (const [text, tag] of [
        ['**text', '<strong>'],
        ['[text](page', '<a '],
      ]) {
        stream.setMarkdown(text);
        expect(update.mock.lastCall?.[0]).toContain(tag);
        stream.setMarkdown(text, { final: true });
        expect(update.mock.lastCall?.[0]).not.toContain(tag);
        expect(update.mock.lastCall?.[0]).toContain(text);
      }
    } finally {
      stream.destroy();
    }
  });
});

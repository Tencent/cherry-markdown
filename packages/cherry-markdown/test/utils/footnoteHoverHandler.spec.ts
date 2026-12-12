import { describe, expect, it, vi } from 'vite-plus/test';
import FootnoteHoverHandler from '../../src/utils/footnoteHoverHandler';

describe('FootnoteHoverHandler', () => {
  it('keeps a footnote bubble inside an editor offset from the viewport origin', () => {
    const editor = document.createElement('div');
    const preview = document.createElement('div');
    const bubble = document.createElement('div');
    const target = document.createElement('a');
    target.dataset.index = '1';
    const note = document.createElement('div');
    note.className = 'one-footnote';
    note.dataset.index = '1';
    preview.append(target, note);
    editor.append(preview, bubble);

    vi.spyOn(editor, 'getBoundingClientRect').mockReturnValue({ left: 120, top: 0, width: 280, height: 200 } as DOMRect);
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ left: 380, top: 100, width: 12, height: 16 } as DOMRect);
    vi.spyOn(bubble, 'offsetWidth', 'get').mockReturnValue(100);
    const cherry = { previewer: { getDomContainer: () => preview } };
    new FootnoteHoverHandler('hover', target, bubble, cherry, undefined).showBubble();

    expect(bubble.style.left).toBe('175px');
  });
});

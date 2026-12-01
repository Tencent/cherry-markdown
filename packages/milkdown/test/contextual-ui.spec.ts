import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import {
  createContextFrame,
  contextOverlayHost,
  placeContextBubble,
  preserveContextSelection,
  watchContextLayout,
} from '../src/wysiwyg/contextual-ui';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('contextual control behavior contract', () => {
  it.each(['text', 'link', 'image'] as const)(
    'preserves the original %s placement formula at viewport edges',
    (kind) => {
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1200);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
      const bubble = document.createElement('div');
      const arrow = kind === 'image' ? undefined : document.createElement('span');
      vi.spyOn(bubble, 'offsetWidth', 'get').mockReturnValue(240);
      vi.spyOn(bubble, 'offsetHeight', 'get').mockReturnValue(48);
      const gap = kind === 'text' ? 10 : 8;
      const bounds = { image: 'both', link: 'bottom', text: 'none' } as const;

      for (const left of [0, 100, 1100]) {
        for (const top of [0, 40, 200, 780, 1000]) {
          const rect = { left, top, bottom: top + 24, width: 80 };
          const above = top - 48 - gap >= 8;
          const expectedLeft = Math.max(8, Math.min(1200 - 240 - 8, left + 80 / 2 - 240 / 2));
          const rawTop = above ? top - 48 - gap : rect.bottom + gap;
          let expectedTop = rawTop;
          if (kind === 'image') expectedTop = Math.max(8, Math.min(800 - 48 - 8, rawTop));
          else if (kind === 'link' && !above) expectedTop = Math.min(800 - 48 - 8, rawTop);
          placeContextBubble(bubble, rect, { gap, bounds: bounds[kind], arrow });
          expect(bubble.style.left).toBe(`${expectedLeft}px`);
          expect(bubble.style.top).toBe(`${expectedTop}px`);
          if (arrow) {
            expect(bubble.classList.contains('is-below')).toBe(!above);
            expect(arrow.className).toBe(above ? 'cherry-bubble-bottom' : 'cherry-bubble-top');
          } else expect(bubble.className).toBe('');
        }
      }
    },
  );

  it('preserves selection without taking over pointer propagation', () => {
    const target = document.createElement('button');
    const parent = document.createElement('div');
    parent.append(target);
    const parentPointer = vi.fn();
    parent.addEventListener('pointerdown', parentPointer);
    target.addEventListener('pointerdown', preserveContextSelection);
    const event = new Event('pointerdown', { bubbles: true, cancelable: true });
    expect(target.dispatchEvent(event)).toBe(false);
    expect(event.defaultPrevented).toBe(true);
    expect(parentPointer).toHaveBeenCalledOnce();
  });

  it('captures nested scroll and keeps scroll/resize policies independent', () => {
    const scroll = vi.fn();
    const resize = vi.fn();
    const target = document.createElement('div');
    document.body.append(target);
    const release = watchContextLayout(document.body, {
      controls: [],
      anchor: () => undefined,
      scroll,
      layout: resize,
    });
    target.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    expect(scroll).toHaveBeenCalledOnce();
    expect(resize).toHaveBeenCalledOnce();
    release();
    release();
    target.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    expect(scroll).toHaveBeenCalledOnce();
    expect(resize).toHaveBeenCalledOnce();
  });

  it('keeps forms open while long URL inputs scroll internally', () => {
    const scroll = vi.fn();
    const form = document.body.appendChild(document.createElement('form'));
    form.className = 'cherry-milkdown-context-form';
    const input = form.appendChild(document.createElement('input'));
    const release = watchContextLayout(document.body, {
      controls: [form],
      anchor: () => undefined,
      scroll,
      layout: scroll,
    });
    try {
      input.dispatchEvent(new Event('scroll'));
      expect(scroll).not.toHaveBeenCalled();
      window.dispatchEvent(new Event('scroll'));
      expect(scroll).toHaveBeenCalledOnce();
    } finally {
      release();
      form.remove();
    }
  });

  it('destroying one subscription does not remove a sibling control subscription', () => {
    const first = vi.fn();
    const second = vi.fn();
    const releaseFirst = watchContextLayout(document.body, {
      controls: [],
      anchor: () => undefined,
      scroll: first,
      layout: first,
    });
    const releaseSecond = watchContextLayout(document.body, {
      controls: [],
      anchor: () => undefined,
      scroll: second,
      layout: second,
    });
    releaseFirst();
    window.dispatchEvent(new Event('resize'));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
    releaseSecond();
  });

  it('subscribes to the owning document window, not the global editor window', () => {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const callback = vi.fn();
    const release = watchContextLayout(iframe.contentDocument!.body, {
      controls: [],
      anchor: () => undefined,
      scroll: callback,
      layout: callback,
    });
    window.dispatchEvent(new Event('resize'));
    expect(callback).not.toHaveBeenCalled();
    iframe.contentWindow!.dispatchEvent(new Event('resize'));
    expect(callback).toHaveBeenCalledOnce();
    release();
  });

  it('shares a visible-only geometry loop and releases it with the last control', async () => {
    vi.useFakeTimers();
    const host = document.body.appendChild(document.createElement('div'));
    let width = 800;
    let top = 30;
    const hostRect = vi.spyOn(host, 'getBoundingClientRect');
    const rect = vi.fn(() => ({
      x: 20,
      y: top,
      width,
      height: 400,
      left: 20,
      top,
      right: 20 + width,
      bottom: top + 400,
      toJSON: () => ({}),
    }));
    const layer = contextOverlayHost(host);
    expect(contextOverlayHost(host)).toBe(layer);
    const bubble = layer.appendChild(document.createElement('div'));
    bubble.hidden = true;
    const first = vi.fn();
    const second = vi.fn();
    const releaseFirst = watchContextLayout(host, { controls: [bubble], anchor: rect, scroll: vi.fn(), layout: first });
    const releaseSecond = watchContextLayout(host, {
      controls: [bubble],
      anchor: rect,
      scroll: vi.fn(),
      layout: second,
    });
    vi.advanceTimersByTime(32);
    expect(rect).not.toHaveBeenCalled();
    bubble.hidden = false;
    await Promise.resolve();
    vi.advanceTimersByTime(16);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(32);
    expect(first).toHaveBeenCalledOnce();
    top = 150;
    vi.advanceTimersByTime(16);
    expect(hostRect).not.toHaveBeenCalled();
    expect(first).toHaveBeenCalledTimes(2);
    expect(first).toHaveBeenLastCalledWith(expect.objectContaining({ top: 150, bottom: 550 }));
    releaseFirst();
    width = 500;
    vi.advanceTimersByTime(16);
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(3);
    bubble.hidden = true;
    await Promise.resolve();
    vi.advanceTimersByTime(16);
    const reads = rect.mock.calls.length;
    vi.advanceTimersByTime(64);
    expect(rect).toHaveBeenCalledTimes(reads);
    bubble.hidden = false;
    await Promise.resolve();
    vi.advanceTimersByTime(16);
    expect(second).toHaveBeenCalledTimes(4);
    releaseSecond();
    releaseSecond();
    expect(layer.isConnected).toBe(false);
    vi.advanceTimersByTime(64);
    expect(contextOverlayHost(host)).not.toBe(layer);
    watchContextLayout(host, { controls: [], anchor: () => undefined, scroll: vi.fn(), layout: vi.fn() })();
  });

  it('repositions only the changed control and detects CSS size overrides at an unchanged anchor', async () => {
    vi.useFakeTimers();
    const host = document.body.appendChild(document.createElement('div'));
    const layer = contextOverlayHost(host);
    const first = layer.appendChild(document.createElement('div'));
    const second = layer.appendChild(document.createElement('div'));
    let width = 160;
    vi.spyOn(first, 'offsetWidth', 'get').mockImplementation(() => width);
    const placeFirst = vi.fn();
    const placeSecond = vi.fn();
    const anchor = () => ({ left: 20, top: 30, right: 100, bottom: 50 });
    const releaseFirst = watchContextLayout(host, { controls: [first], anchor, scroll: vi.fn(), layout: placeFirst });
    const releaseSecond = watchContextLayout(host, {
      controls: [second],
      anchor,
      scroll: vi.fn(),
      layout: placeSecond,
    });
    await Promise.resolve();
    vi.advanceTimersByTime(16);
    expect(placeFirst).toHaveBeenCalledOnce();
    expect(placeSecond).toHaveBeenCalledOnce();
    width = 240;
    vi.advanceTimersByTime(16);
    expect(placeFirst).toHaveBeenCalledTimes(2);
    expect(placeSecond).toHaveBeenCalledOnce();
    releaseFirst();
    releaseSecond();
  });

  it('keeps overlay ownership independent between editor hosts', () => {
    const first = document.body.appendChild(document.createElement('div'));
    const second = document.body.appendChild(document.createElement('div'));
    const firstLayer = contextOverlayHost(first);
    const secondLayer = contextOverlayHost(second);
    const releaseFirst = watchContextLayout(first, {
      controls: [],
      anchor: () => undefined,
      scroll: vi.fn(),
      layout: vi.fn(),
    });
    const releaseSecond = watchContextLayout(second, {
      controls: [],
      anchor: () => undefined,
      scroll: vi.fn(),
      layout: vi.fn(),
    });
    releaseFirst();
    expect(firstLayer.isConnected).toBe(false);
    expect(secondLayer.isConnected).toBe(true);
    releaseSecond();
    expect(secondLayer.isConnected).toBe(false);
  });

  it('coalesces updates and cancels positioning before teardown', () => {
    vi.useFakeTimers();
    const update = vi.fn();
    const frame = createContextFrame(update);
    frame.schedule();
    frame.schedule();
    vi.advanceTimersByTime(16);
    expect(update).toHaveBeenCalledOnce();
    frame.schedule();
    frame.cancel();
    frame.cancel();
    vi.advanceTimersByTime(16);
    expect(update).toHaveBeenCalledOnce();
  });

  it('keeps scheduled positioning work isolated between controls', () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const second = vi.fn();
    const firstFrame = createContextFrame(first);
    const secondFrame = createContextFrame(second);
    firstFrame.schedule();
    secondFrame.schedule();
    firstFrame.cancel();
    vi.advanceTimersByTime(16);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});

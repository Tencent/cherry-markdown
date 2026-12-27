import { expect, it } from 'vitest';
import { captureSize } from '../src/services/export/captureSize';

it('keeps normal screenshots at least double density', () => {
  expect(captureSize(800, 600, 1)).toEqual({ width: 1600, height: 1200, scale: 2 });
  expect(captureSize(800, 600, 3).scale).toBe(3);
});

it.each([
  [800, 100000],
  [100000, 800],
  [6000, 6000],
  [3011, 7111],
])('fits the entire %i × %i preview on one canvas', (w, h) => {
  const { width, height, scale } = captureSize(w, h, 2);
  expect(Math.max(width, height)).toBeLessThanOrEqual(16384);
  expect(width * height).toBeLessThanOrEqual(4096 ** 2);
  expect(scale).toBeGreaterThan(0);
  expect(w * scale).toBeLessThanOrEqual(width);
  expect(h * scale).toBeLessThanOrEqual(height);
});

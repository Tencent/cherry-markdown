import { describe, expect, it } from 'vite-plus/test';
import Cherry from '../src/Cherry';

describe('Cherry.getFirstLineText', () => {
  it.each([
    ['A single heading', 'A single heading'],
    ['\n  First heading\nSecond heading', 'First heading'],
    [' \n ', 'fallback'],
  ])('reads the first nonblank preview line in %j', (innerText, expected) => {
    const instance = {
      status: { previewer: 'show' },
      previewer: { getDomContainer: () => ({ innerText }) },
    };
    expect(Cherry.prototype.getFirstLineText.call(instance, 'fallback')).toBe(expected);
  });
});

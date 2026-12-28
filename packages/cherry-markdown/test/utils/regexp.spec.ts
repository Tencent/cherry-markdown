import { describe, expect, it } from 'vite-plus/test';
import { getValueWithoutCode, getListFromStr, URL_INLINE_NO_SLASH } from '../../src/utils/regexp';

describe('utils/regexp', () => {
  it('公共代码遮蔽保留标签、尖括号和美元符号以及原始偏移', () => {
    expect(getValueWithoutCode('`![a](b) #B <x> $`')).toBe('`..a..b. #B <x> $`');
  });

  it('preserves a leading word followed by a period when formatting a list', () => {
    expect(getListFromStr('Note. Keep this text\n  Dr. Smith', 'ul')).toBe('- Note. Keep this text\n  - Dr. Smith');
  });

  it('converts existing list markers without leaving a second marker', () => {
    expect(getListFromStr('1. first\n  en-b. nested\n* last', 'ul')).toBe('- first\n  - nested\n- last');
  });
  it('ip address', () => {
    const cases = [
      {
        str: 'http://192.168.1.100',
        match: '192.168.1.100',
      },
      {
        str: 'http://192.168.1.300',
        match: '192.168.1.30',
      },
      {
        str: 'http://192.168.291.100',
        match: null,
      },
    ];
    cases.forEach((item) => {
      const match = item.str.match(URL_INLINE_NO_SLASH);
      if (!item.match) {
        expect(match).toBe(null);
      } else {
        expect(match[0]).toBe(item.match);
      }
    });
  });
});

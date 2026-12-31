import { describe, expect, it } from 'vite-plus/test';
import BackgroundColor from '../../../src/core/hooks/BackgroundColor';
import Color from '../../../src/core/hooks/Color';
import HighLight from '../../../src/core/hooks/HighLight';
import Ruby from '../../../src/core/hooks/Ruby';
import Size from '../../../src/core/hooks/Size';
import Sub from '../../../src/core/hooks/Sub';
import Sup from '../../../src/core/hooks/Sup';
import Underline from '../../../src/core/hooks/Underline';

describe('core/hooks inline typography', () => {
  it.each([
    [Color, '!!red 前景!!', ['', 'red', '前景']],
    [BackgroundColor, '!!!#abc 背景!!!', ['', '#abc', '背景']],
    [Size, '!18 字号!', ['', '18', '字号']],
    [Sub, '^^下标^^', ['', '下标']],
    [Sup, '^上标^', ['', '上标']],
    [Ruby, ' {字|zi} ', [' ', '字', 'zi', ' ']],
    [Underline, ' /下划线/ ', [' ', '下划线', ' ']],
    [HighLight, ' ==高亮==\n', [' ', '高亮', '\n']],
  ] as const)('preserves capture groups and isolates global matches for %s', (Hook, source, groups) => {
    const first = new Hook({}).RULE.reg;
    const second = new Hook({}).RULE.reg;

    expect(first.global).toBe(true);
    expect(first.exec(source)?.slice(1)).toEqual(groups);
    expect(second.lastIndex).toBe(0);
    expect(second.exec(source)?.slice(1)).toEqual(groups);
  });

  it('renders one- and two-digit font sizes and rejects malformed syntax', () => {
    const hook = new Size({});

    expect(hook.makeHtml('!9 small! !24 large!')).toBe(
      '<span style="font-size:9px;line-height:1em;">small</span> <span style="font-size:24px;line-height:1em;">large</span>',
    );
    expect(hook.makeHtml('plain text')).toBe('plain text');
    expect(hook.makeHtml('!123 too-large!')).toBe('!123 too-large!');
    expect(hook.makeHtml('\\!24 escaped!')).toBe('\\!24 escaped!');
  });

  it('renders only whitespace-bounded underline syntax', () => {
    const hook = new Underline({});

    expect(hook.makeHtml('before /underlined/ after')).toBe(
      'before <span style="text-decoration: underline;">underlined</span> after',
    );
    expect(hook.makeHtml('/start/')).toBe('<span style="text-decoration: underline;">start</span>');
    expect(hook.makeHtml('word/kept/word')).toBe('word/kept/word');
    expect(hook.makeHtml('/line\nbreak/')).toBe('/line\nbreak/');
  });
});

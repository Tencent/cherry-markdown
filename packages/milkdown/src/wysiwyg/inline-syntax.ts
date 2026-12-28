import { inlineRules as rules, type InlineRule } from '#engine';

// 捕获组到 Mark 的映射只用于编辑，语法边界由 Cherry 提供。
type Groups = { text: number; attribute?: number; trailing?: number };
const styled = { attribute: 2, text: 3 };
const bounded = { text: 2, trailing: 3 };

function inlineSyntax(type: string, rule: InlineRule, groups: Groups, attribute?: string) {
  const group = groups.attribute;
  return {
    type,
    groups: { leading: 1, ...groups },
    pattern: new RegExp(rule.begin + rule.content + rule.end),
    attrs: attribute && group ? (match: RegExpMatchArray) => ({ [attribute]: match[group] ?? '' }) : undefined,
  };
}

function nestedColor(outer: InlineRule, inner: InlineRule) {
  const content = outer.content.replace('([\\w\\W]+?)', () => `(${inner.begin}${inner.content}${inner.end})`);
  return { ...outer, content };
}

export const cherryInlineSyntax = [
  inlineSyntax('cherry_background_color', rules.BackgroundColor, styled, 'color'),
  inlineSyntax('cherry_color', rules.Color, styled, 'color'),
  inlineSyntax('cherry_font_size', rules.Size, styled, 'size'),
  inlineSyntax('cherry_subscript', rules.Sub, { text: 2 }),
  inlineSyntax('cherry_superscript', rules.Sup, { text: 2 }),
  inlineSyntax('cherry_ruby', rules.Ruby, { text: 2, attribute: 3, trailing: 4 }, 'annotation'),
  inlineSyntax('cherry_underline', rules.Underline, bounded),
  inlineSyntax('cherry_highlight', rules.HighLight, bounded),
];

export const cherryInlineMatchers = [
  inlineSyntax('cherry_color', nestedColor(rules.Color, rules.BackgroundColor), styled, 'color'),
  inlineSyntax('cherry_background_color', nestedColor(rules.BackgroundColor, rules.Color), styled, 'color'),
  ...cherryInlineSyntax,
];

/** While typing, a shorter delimiter must not consume an unfinished longer one. */
export function inlineInputPattern(syntax: ReturnType<typeof inlineSyntax>) {
  let source = syntax.pattern.source;
  if (syntax.type === 'cherry_superscript') {
    source = `${rules.Sup.begin}(?!\\^)${rules.Sup.content}${rules.Sup.end}(?!\\^)`;
    source = `(?<!\\^)${source}`;
  } else if (syntax.type === 'cherry_color' || syntax.type === 'cherry_font_size') {
    source = `(?<!!)${source}`;
  }
  return new RegExp(`${source}$`, 'd');
}

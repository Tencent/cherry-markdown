import { inlineRules as rules, type InlineRule } from 'cherry-markdown/shared.js';

/** Import and live input share Cherry's capture map, including nested colors. */
function inlineSyntax(type: string, rule: InlineRule, attribute?: string, content = rule.content) {
  const { groups } = rule;
  const group = groups.attribute;
  return {
    type,
    groups,
    pattern: new RegExp(rule.begin + content + rule.end),
    attrs: attribute && group ? (match: RegExpMatchArray) => ({ [attribute]: match[group] ?? '' }) : undefined,
  };
}

export const cherryInlineSyntax = [
  inlineSyntax('cherry_background_color', rules.BackgroundColor, 'color'),
  inlineSyntax('cherry_color', rules.Color, 'color'),
  inlineSyntax('cherry_font_size', rules.Size, 'size'),
  inlineSyntax('cherry_subscript', rules.Sub),
  inlineSyntax('cherry_superscript', rules.Sup),
  inlineSyntax('cherry_ruby', rules.Ruby, 'annotation'),
  inlineSyntax('cherry_underline', rules.Underline),
  inlineSyntax('cherry_highlight', rules.HighLight),
];

export const cherryInlineMatchers = [
  inlineSyntax('cherry_color', rules.Color, 'color', rules.Color.nestedContent),
  inlineSyntax('cherry_background_color', rules.BackgroundColor, 'color', rules.BackgroundColor.nestedContent),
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

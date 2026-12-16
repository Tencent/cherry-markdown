import { isLookbehindSupported } from '../utils/regexp.js';

const prefix = isLookbehindSupported() ? '((?<!\\\\))' : '(^|[^\\\\])';
// Keep capture positions beside the grammar. The first capture preserves the
// leading separator, including the fallback for browsers without lookbehind.
const rule = (begin, content, end, groups, nestedContent) =>
  Object.freeze({ begin, content, end, groups: Object.freeze({ leading: 1, ...groups }), nestedContent });

const foreground = '(#[0-9a-zA-Z]{3,6}|[a-z]{3,20})[\\s]';
const background = '(#[0-9a-zA-Z]{3,6}|[a-z]{3,10})[\\s]';
const body = '([\\w\\W]+?)';
const parameterized = { attribute: 2, text: 3 };
const bounded = { text: 2, trailing: 3 };
function color(marker, attribute, innerMarker, innerAttribute) {
  const inner = prefix + innerMarker + innerAttribute + body + innerMarker;
  return rule(prefix + marker, attribute + body, marker, parameterized, attribute + '(' + inner + ')');
}

export const inlineRules = Object.freeze({
  Color: color('!!', foreground, '!!!', background),
  BackgroundColor: color('!!!', background, '!!', foreground),
  Size: rule(prefix + '!', '([0-9]{1,2})[\\s]([\\w\\W]*?)', '!', parameterized),
  Sub: rule(prefix + '\\^\\^', body, '\\^\\^', { text: 2 }),
  Sup: rule(prefix + '\\^', body, '\\^', { text: 2 }),
  Ruby: rule('(^| )\\{', '([^\n]+?)\\|([^\n]+?)', '\\}( |$)', { text: 2, attribute: 3, trailing: 4 }),
  Underline: rule('(^| )\\/', '([^\\n]+?)', '\\/( |$)', bounded),
  HighLight: rule('(^| )==', '([^\\n]+?)', '==( |$|\\n)', bounded),
});

// A global RegExp has mutable lastIndex. Only the grammar is shared.
export function createInlineRule(name) {
  const { begin, content, end } = inlineRules[name];
  return { begin, content, end, reg: new RegExp(begin + content + end, 'g') };
}

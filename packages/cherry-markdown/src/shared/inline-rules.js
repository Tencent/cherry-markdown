import { isLookbehindSupported } from '../utils/regexp.js';

const prefix = isLookbehindSupported() ? '((?<!\\\\))' : '(^|[^\\\\])';
const rule = (begin, content, end) => Object.freeze({ begin, content, end });

export const inlineRules = Object.freeze({
  Color: rule(prefix + '!!', '(#[0-9a-zA-Z]{3,6}|[a-z]{3,20})[\\s]([\\w\\W]+?)', '!!'),
  BackgroundColor: rule(prefix + '!!!', '(#[0-9a-zA-Z]{3,6}|[a-z]{3,10})[\\s]([\\w\\W]+?)', '!!!'),
  Size: rule(prefix + '!', '([0-9]{1,2})[\\s]([\\w\\W]*?)', '!'),
  Sub: rule(prefix + '\\^\\^', '([\\w\\W]+?)', '\\^\\^'),
  Sup: rule(prefix + '\\^', '([\\w\\W]+?)', '\\^'),
  Ruby: rule('(^| )\\{', '([^\n]+?)\\|([^\n]+?)', '\\}( |$)'),
  Underline: rule('(^| )\\/', '([^\\n]+?)', '\\/( |$)'),
  HighLight: rule('(^| )==', '([^\\n]+?)', '==( |$|\\n)'),
});

// A global RegExp has mutable lastIndex. Only the grammar is shared.
export function createInlineRule(name) {
  const { begin, content, end } = inlineRules[name];
  return { begin, content, end, reg: new RegExp(begin + content + end, 'g') };
}

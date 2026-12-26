import { isLookbehindSupported } from '../utils/regexp.js';

const prefix = isLookbehindSupported() ? '((?<!\\\\))' : '(^|[^\\\\])';
const rule = (begin, content, end) => Object.freeze({ begin, content, end });
const body = '([\\w\\W]+?)';

export const inlineRules = Object.freeze({
  Color: rule(prefix + '!!', '(#[0-9a-zA-Z]{3,6}|[a-z]{3,20})[\\s]' + body, '!!'),
  BackgroundColor: rule(prefix + '!!!', '(#[0-9a-zA-Z]{3,6}|[a-z]{3,10})[\\s]' + body, '!!!'),
  Size: rule(prefix + '!', '([0-9]{1,2})[\\s]([\\w\\W]*?)', '!'),
  Sub: rule(prefix + '\\^\\^', body, '\\^\\^'),
  Sup: rule(prefix + '\\^', body, '\\^'),
  Ruby: rule('(^| )\\{', '([^\n]+?)\\|([^\n]+?)', '\\}( |$)'),
  Underline: rule('(^| )\\/', '([^\\n]+?)', '\\/( |$)'),
  HighLight: rule('(^| )==', '([^\\n]+?)', '==( |$|\\n)'),
});

// 每个 Hook 单独创建正则，避免共享全局匹配的 lastIndex。
export function createInlineRule(name) {
  const { begin, content, end } = inlineRules[name];
  return { begin, content, end, reg: new RegExp(begin + content + end, 'g') };
}

import { isLookbehindSupported } from '../utils/regexp.js';

// 跳过转义的起始标记。支持后行断言时首个捕获组为空，否则捕获前导字符，保证后续组号一致。
const prefix = isLookbehindSupported() ? '((?<!\\\\))' : '(^|[^\\\\])';

/**
 * @param {string} begin 起始标记及其匹配条件
 * @param {string} content 正文及可选属性的匹配规则
 * @param {string} end 结束标记及其匹配条件
 */
const rule = (begin, content, end) => Object.freeze({ begin, content, end });
const body = '([\\w\\W]+?)';

/**
 * Cherry Hook 和 Milkdown 同步脚本共用的内部语法定义。
 * 调整捕获组顺序或含义时，需同时检查 Cherry 的渲染回调和 Milkdown 的解析逻辑。
 */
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

/**
 * 每个 Hook 单独创建正则，避免共享全局匹配的 lastIndex。
 * @param {keyof typeof inlineRules} name 行内语法名称
 */
export function createInlineRule(name) {
  const { begin, content, end } = inlineRules[name];
  return { begin, content, end, reg: new RegExp(begin + content + end, 'g') };
}

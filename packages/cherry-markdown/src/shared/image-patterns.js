import { replaceInlineCode } from './inline-code.js';

// 渲染和编辑共用指令边界。允许连续的 # 指令，不能截取普通标签的前缀。
export const imagePatterns = {
  size: /#(?:[0-9]+(?:px|em|pt|pc|in|mm|cm|ex|%)|auto)(?![\p{L}\p{M}\p{N}_-])/gu,
  decoration: /#(?:border|shadow|radius|B|S|R)(?![\p{L}\p{M}\p{N}_-])/gu,
  alignment: /#(?:center|right|left|float-right|float-left)(?![\p{L}\p{M}\p{N}_-])/gu,
};

// 等长遮蔽，奇数个反斜杠转义 #，偶数个保留指令。渲染阶段行内代码已由 Hook 处理。
export function editableAlt(raw, inlineCode = true) {
  const alt = inlineCode ? replaceInlineCode(raw, (code) => code.replace(/#/g, '.')) : raw;
  return alt.replace(/\\+#?/g, (token) =>
    token.endsWith('#') && token.length % 2 === 0 ? token.slice(0, -1) + '.' : token,
  );
}

// 只替换选中的指令。返回相对描述起点的区间，供 CodeMirror 和 Milkdown 共用。
export function imageChanges(alt, kind, value, longName, separator = ' ') {
  const matches = Array.from(alt.matchAll(imagePatterns[kind])).filter(
    ([token]) => !longName || token === longName || token === value,
  );
  if (!matches.length) {
    if (!value) return [];
    const prefix = alt.endsWith('\\') ? ' ' : alt && separator;
    return [{ from: alt.length, to: alt.length, insert: prefix + value }];
  }
  const changes = [];
  for (const match of matches) {
    const from = match.index;
    const to = from + match[0].length;
    const insert = !longName && !changes.length ? value : '';
    const previous = changes[changes.length - 1];
    if (previous && !previous.insert && (previous.to === from || alt.slice(previous.to, from) === ' '))
      previous.to = to;
    else changes.push({ from, to, insert });
  }
  for (const change of changes) {
    const { from, to, insert } = change;
    if (insert) continue;
    // 不吞掉描述和下一条指令之间的空格，也不能让反斜杠紧贴闭合的 ]。
    if (alt[from - 1] === ' ' && alt[from - 2] !== '\\' && (to === alt.length || alt[to] === ' ')) change.from--;
    if (alt[from - 1] === '\\' && to === alt.length) change.insert = ' ';
  }
  return changes;
}

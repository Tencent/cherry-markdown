// 每个调用方独立持有全局正则，避免 test 的 lastIndex 影响后续匹配。
export const getInlineCodeReg = () => /(`+)(.+?(?:\n.+?)*?)\1/g;
export const escapedBacktick = /\\`/g;

// 与 CodeBlock.makeInlineCode 一样先跳过转义反引号，匹配位置始终对应原文。
export function replaceInlineCode(raw, render) {
  if (!raw.includes('`')) return raw;
  let result = '';
  let start = 0;
  for (const match of raw.replace(escapedBacktick, '..').matchAll(getInlineCodeReg())) {
    if (match[2].trim() === '`') continue;
    const end = match.index + match[0].length;
    result += raw.slice(start, match.index) + render(raw.slice(match.index, end), match[1].length);
    start = end;
  }
  return result + raw.slice(start);
}

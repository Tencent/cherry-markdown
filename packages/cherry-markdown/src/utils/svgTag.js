/**
 * Copyright (C) 2021 Tencent.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
/**
 * svg 标签扫描工具，支持嵌套 svg
 */

// 在 HtmlBlock 转义前扫描源码，不匹配用户输入的转义实体。
const SVG_TAG_REG = /<(\/?)svg(?=[\s/>]|$)|<!--|<!\[CDATA\[/gi;

/**
 * 从标签名之后开始找标签自身的结束位置，跳过引号内的内容
 * @param {string} str
 * @param {number} from 标签名之后的位置
 * @returns {number} 标签自身的结束位置（不含），标签还没闭合时返回 -1
 */
export function findTagEnd(str, from) {
  let quote = '';
  for (let i = from; i < str.length; i++) {
    const char = str[i];
    if (quote) {
      if (char === quote) {
        quote = '';
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '>') {
      return i + 1;
    }
  }
  return -1;
}

/** @typedef {{ type: 'begin' | 'end' | 'partial' | 'recover', index: number, end: number }} SvgTag */

/**
 * 扫描字符串中的 svg 起始/结束标签，支持嵌套
 * @param {string} str
 * @param {boolean} [recover] 是否恢复未闭合图形之后的正文
 * @returns {SvgTag[]}
 *   index：标签的起始位置；end：标签自身的结束位置（不含），-1 表示标签还没闭合
 */
export function scanSvgTags(str, recover = false) {
  /** @type {SvgTag[]} */
  const tags = [];
  SVG_TAG_REG.lastIndex = 0;
  let match;
  while ((match = SVG_TAG_REG.exec(str)) !== null) {
    // 注释和 CDATA 中的标签是文字，未结束时整段留到下一帧。
    if (match[1] === undefined) {
      const delimiter = match[0] === '<!--' ? '-->' : ']]>';
      const close = str.indexOf(delimiter, SVG_TAG_REG.lastIndex);
      if (close === -1) {
        tags.push({ type: 'partial', index: match.index, end: -1 });
        break;
      }
      SVG_TAG_REG.lastIndex = close + delimiter.length;
      continue;
    }
    const end = findTagEnd(str, SVG_TAG_REG.lastIndex);
    tags.push({ type: match[1] ? 'end' : 'begin', index: match.index, end });
    if (end === -1) break;
    // 自闭合 SVG 相当于一对开始和结束标签，不增加后续嵌套深度。
    if (!match[1] && str[end - 2] === '/') {
      tags.push({ type: 'end', index: end, end });
    }
    SVG_TAG_REG.lastIndex = end;
  }
  if (!recover) return tags;

  // 完整的图始终按原边界处理。只有未配对的开始标签才可能需要提前结束。
  const pending = [];
  for (const tag of tags) {
    if (tag.end < 0) break;
    if (tag.type === 'begin') pending.push(tag);
    else pending.pop();
  }
  if (!pending.length) return tags;

  /** @type {SvgTag[]} */
  const result = [];
  let i = 0;
  let recoveredUntil = 0;
  for (const root of pending) {
    if (root.index < recoveredUntil) continue;
    const boundary = findMarkdownBoundary(str, root.end);
    if (boundary < 0) break;
    recoveredUntil = boundary;
    // 自闭合子图的虚拟结束标签恰好可能落在正文边界上。
    while (i < tags.length && tags[i].end >= 0 && tags[i].end <= boundary) {
      result.push(tags[i]);
      i += 1;
    }
    result.push({ type: 'recover', index: boundary, end: boundary });
  }
  return result.length ? result.concat(tags.slice(i)) : tags;
}

/**
 * 仅检查未闭合的图。图元之间的普通文字不属于 SVG，留给后续 Markdown 钩子。
 * 保留分隔空白，避免把下一行的列表、表格或标题拼到当前行。
 * @param {string} str
 * @param {number} from
 */
function findMarkdownBoundary(str, from) {
  let textDepth = 0;
  let pos = from;
  while (pos < str.length) {
    const next = str.indexOf('<', pos);
    if (!textDepth && /\S/.test(str.slice(pos, next < 0 ? str.length : next))) return pos;
    if (next < 0) break;
    let delimiter = '';
    if (str.startsWith('<!--', next)) delimiter = '-->';
    else if (str.startsWith('<![CDATA[', next)) delimiter = ']]>';
    if (delimiter) {
      const close = str.indexOf(delimiter, next + 4);
      if (close < 0) break;
      pos = close + delimiter.length;
      continue;
    }
    pos = findTagEnd(str, next + 1);
    if (pos < 0) break;
    const tag = str.slice(next, pos);
    if (/^<\/?(?:text|title|desc|style|script)(?=[\s/>])/i.test(tag) && !tag.endsWith('/>')) {
      textDepth = Math.max(0, textDepth + (tag[1] === '/' ? -1 : 1));
    }
  }
  return -1;
}

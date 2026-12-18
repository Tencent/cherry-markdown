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
import { isAutoLinkTag } from './sanitize';

/**
 * svg 标签扫描工具，支持嵌套 svg
 */

// 在 HtmlBlock 转义前扫描源码，不匹配用户输入的转义实体。
const SVG_TAG_REG = /<(\/?)(svg|style|script)(?=[\s/>]|$)|<!--|<!\[CDATA\[/gi;

// 仅在渐进绘制的 SVG 内扫描普通图元，图外仍快速跳过 Markdown。
// 普通图元也匹配标签名，避免对每个图元执行自动链接规则。只有特殊容器需要捕获名称。
const SVG_CONTENT_REG =
  /<(\/?)(?:(svg|text|title|desc|metadata|style|script)|[a-z][\w-]*)(?=[\s/>]|$)|<!--|<!\[CDATA\[/iy;

const RAW_END = {
  style: /<\/style\s*>|</gi,
  script: /<\/script\s*>|</gi,
};

/**
 * 从已匹配的前缀之后开始找标签自身的结束位置，跳过引号内的内容
 * @param {string} str
 * @param {number} from 已匹配前缀之后的位置
 * @param {{ boundary: number }} [root] 记录根标签属性值之外的正文候选位置
 * @returns {number} 标签自身的结束位置（不含），标签还没闭合时返回 -1
 */
function findTagEnd(str, from, root) {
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
    // 仅在引号外记录段落边界。跨行属性或随后正常闭合的根标签不受影响。
    if (root && char === '\n' && root.boundary < 0) {
      const paragraph = /\n[ \t]*\n(?=\S)(?![\w:.-]+[ \t]*=)/y;
      paragraph.lastIndex = i;
      if (paragraph.test(str)) root.boundary = i;
    }
    // 未加引号的 < 不属于属性。不能借用下一块的 > 闭合当前根标签。
    if (root && char === '<') return -1;
    if (char === '>') {
      return i + 1;
    }
  }
  return -1;
}

// 注释和 CDATA 只查找各自的结束标记，内容不参与标签配对。
function skipLiteral(str, match) {
  const delimiter = match[0] === '<!--' ? '-->' : ']]>';
  const close = str.indexOf(delimiter, match.index + match[0].length);
  return close < 0 ? -1 : close + delimiter.length;
}

// 图内样式和脚本中的伪标签不能参与配对，也不能让 DOM 提前闭合 SVG。
function skipRawText(str, start, delimiter, frame) {
  delimiter.lastIndex = start;
  let match;
  while ((match = delimiter.exec(str))) {
    if (match[0] !== '<') return delimiter.lastIndex;
    if (frame) (frame.raw ??= []).push(match.index);
  }
  return -1;
}

// 尚未匹配到标签名时，区分未写完的图元、比较式和 Markdown 自动链接。
function readLessThan(str, index, textDepth) {
  if (!textDepth && /[ \t\d]/.test(str[index + 1])) return { boundary: true, end: index + 1 };
  const end = findTagEnd(str, index + 1);
  const boundary = !textDepth && end > 0 && isAutoLinkTag(str.slice(index, end));
  return { index, end, boundary };
}

// 图外只找 SVG 边界。图内按标签前进，只有文本容器外的内容才可能是正文。
function readSvgPart(str, pos, current, state) {
  let match;
  let index;
  if (state.recover && current?.boundary < 0) {
    index = str.indexOf('<', pos);
    const limit = index < 0 ? str.length : index;
    if (!state.textDepth && limit > pos && /\S/.test(str.slice(pos, limit))) return { boundary: true, end: limit };
    if (index < 0) return;
    SVG_CONTENT_REG.lastIndex = index;
    match = SVG_CONTENT_REG.exec(str);
    if (!match) return readLessThan(str, index, state.textDepth);
  } else {
    SVG_TAG_REG.lastIndex = pos;
    match = SVG_TAG_REG.exec(str);
    if (!match) return;
    index = match.index;
  }

  if (match[1] === undefined) return { index, end: skipLiteral(str, match) };
  const from = index + match[0].length;
  if (!match[2]) return { index, end: findTagEnd(str, from) };
  const name = match[2].toLowerCase();
  const rawEnd = RAW_END[name];
  if (rawEnd && !current) return { index, end: from };

  const closing = !!match[1];
  const root = state.recover && !current && name === 'svg' && !closing ? { boundary: -1 } : undefined;
  const end = findTagEnd(str, from, root);
  if (root && end < 0 && root.boundary >= 0) {
    return { index, end: root.boundary, name, interrupted: true };
  }
  const selfClosing = end > 0 && str[end - 2] === '/';
  if (rawEnd) {
    if (end < 0 || closing || selfClosing) return { index, end };
    return { index, end: skipRawText(str, end, rawEnd, state.frame) };
  }
  return { index, end, name, closing, selfClosing };
}

/** @typedef {{ type: 'begin' | 'end' | 'partial' | 'recover', index: number, end: number, incompleteRoot?: boolean }} SvgTag */

/**
 * 扫描字符串中的 svg 起始/结束标签，支持嵌套
 * @param {string} str
 * @param {boolean} [recover] 是否恢复未闭合图形之后的正文
 * @param {{ unclosed?: boolean, raw?: number[] }} [frame] 本帧的光标状态和原始文本中要屏蔽的左尖括号位置
 * @returns {SvgTag[]}
 *   index：标签的起始位置；end：标签自身的结束位置（不含），-1 表示标签还没闭合
 */
export function scanSvgTags(str, recover = false, frame) {
  /** @type {SvgTag[]} */
  const tags = [];
  // 每层只记第一个正文候选位置。收到配对结束标签时直接丢弃，不切开完整图形。
  /** @type {Array<{ boundary: number, offset: number }>} */
  const pending = [];
  const state = { recover, frame, textDepth: 0 };
  let pos = 0;
  while (pos < str.length) {
    const current = pending[pending.length - 1];
    const part = readSvgPart(str, pos, current, state);
    if (!part) break;
    const { index, end, name, closing, selfClosing } = part;
    if (part.boundary) {
      // 保留分隔空白，避免破坏后续列表、表格和标题的行首。
      current.boundary = pos;
      current.offset = tags.length;
      pos = end;
      continue;
    }
    if (name === 'svg') {
      tags.push({ type: closing ? 'end' : 'begin', index, end });
      if (end < 0) break;
      if (part.interrupted) {
        tags.push({ type: 'recover', index: end, end, incompleteRoot: true });
      } else if (closing) {
        pending.pop();
        if (!pending.length) state.textDepth = 0;
      } else if (selfClosing) {
        tags.push({ type: 'end', index: end, end });
      } else {
        pending.push({ boundary: -1, offset: -1 });
      }
    } else if (end < 0) {
      tags.push({ type: 'partial', index, end });
      break;
    } else if (name && !selfClosing) {
      state.textDepth = Math.max(0, state.textDepth + (closing ? -1 : 1));
    }
    pos = end;
  }

  if (!recover) return tags;
  if (frame) {
    // 最内层已恢复正文时，外层也一并结束。未写完的起始标签尚未入栈。
    const last = tags[tags.length - 1];
    const innermost = pending[pending.length - 1];
    frame.unclosed = innermost?.boundary < 0 || (last?.type === 'begin' && last.end < 0);
  }
  return mergeBoundaries(tags, pending);
}

function mergeBoundaries(tags, pending) {
  // 只合并未闭合层留下的候选，不再回读源码。
  /** @type {SvgTag[]} */
  const result = [];
  let from = 0;
  for (const { boundary, offset } of pending) {
    if (boundary < 0) continue;
    for (; from < offset; from += 1) result.push(tags[from]);
    result.push({ type: 'recover', index: boundary, end: boundary });
  }
  return from ? result.concat(tags.slice(from)) : tags;
}

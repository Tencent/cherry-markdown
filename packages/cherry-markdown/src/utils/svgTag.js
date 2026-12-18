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
 * @returns {number} 标签自身的结束位置（不含），标签还没闭合时返回 -1
 */
function findTagEnd(str, from) {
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
  let textDepth = 0;
  let pos = 0;
  while (pos < str.length) {
    const current = pending[pending.length - 1];
    let match;
    let index;
    const inDrawing = recover && current && current.boundary < 0;
    if (inDrawing) {
      index = str.indexOf('<', pos);
      if (!textDepth && index !== pos && /\S/.test(str.slice(pos, index < 0 ? str.length : index))) {
        // 把分隔空白留给后续 Markdown，保留列表、表格和标题的行首。
        current.boundary = pos;
        current.offset = tags.length;
        // 候选正文中可能有小于号，接下来只查找 SVG 边界。
        pos = index < 0 ? str.length : index;
        continue;
      }
      if (index < 0) break;
      SVG_CONTENT_REG.lastIndex = index;
      match = SVG_CONTENT_REG.exec(str);
    } else {
      SVG_TAG_REG.lastIndex = pos;
      match = SVG_TAG_REG.exec(str);
      if (!match) break;
      index = match.index;
    }

    if (match && match[1] === undefined) {
      const delimiter = match[0] === '<!--' ? '-->' : ']]>';
      const close = str.indexOf(delimiter, index + match[0].length);
      if (close < 0) {
        tags.push({ type: 'partial', index, end: -1 });
        break;
      }
      pos = close + delimiter.length;
      continue;
    }

    const name = match?.[2]?.toLowerCase();
    const raw = name === 'style' || name === 'script';
    if (raw && !current) {
      pos = index + match[0].length;
      continue;
    }
    // 普通小于号不能吞掉后面的标签。单独的 < 仍可能是下一帧的图元开头。
    const possibleText = inDrawing && !textDepth && !match;
    const comparison = possibleText && /[ \t\d]/.test(str[index + 1]);
    const end = comparison ? -1 : findTagEnd(str, index + (match?.[0].length ?? 1));
    if (comparison || (possibleText && end > 0 && isAutoLinkTag(str.slice(index, end)))) {
      current.boundary = pos;
      current.offset = tags.length;
      pos = comparison ? index + 1 : end;
      continue;
    }
    if (name !== 'svg') {
      if (end < 0) {
        tags.push({ type: 'partial', index, end });
        break;
      }
      if (raw && !match[1] && str[end - 2] !== '/') {
        // 图内禁用的原始文本不能参与 SVG 配对。闭合前只显示此前完成的图元。
        const delimiter = RAW_END[name];
        delimiter.lastIndex = end;
        let close;
        while ((close = delimiter.exec(str)) && close[0] === '<') {
          if (frame) (frame.raw ??= []).push(close.index);
        }
        if (!close) {
          tags.push({ type: 'partial', index, end: -1 });
          break;
        }
        pos = delimiter.lastIndex;
        continue;
      }
      if (name && !raw && str[end - 2] !== '/') textDepth = Math.max(0, textDepth + (match[1] ? -1 : 1));
    } else {
      tags.push({ type: match[1] ? 'end' : 'begin', index, end });
      if (end < 0) break;
      if (match[1]) {
        pending.pop();
        if (!pending.length) textDepth = 0;
      } else if (str[end - 2] === '/') {
        tags.push({ type: 'end', index: end, end });
      } else {
        pending.push({ boundary: -1, offset: -1 });
      }
    }
    pos = end;
  }

  if (!recover) return tags;
  if (frame) {
    // 最内层已恢复正文时，外层也一并结束。未写完的起始标签尚未入栈。
    const last = tags[tags.length - 1];
    frame.unclosed = pending[pending.length - 1]?.boundary < 0 || (last?.type === 'begin' && last.end < 0);
  }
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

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

/** @typedef {{ type: 'begin' | 'end' | 'partial', index: number, end: number }} SvgTag */

/**
 * 扫描字符串中的 svg 起始/结束标签，支持嵌套
 * @param {string} str
 * @returns {SvgTag[]}
 *   index：标签的起始位置；end：标签自身的结束位置（不含），-1 表示标签还没闭合
 */
export function scanSvgTags(str) {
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
  return tags;
}

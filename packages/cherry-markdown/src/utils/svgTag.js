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

/**
 * 外层 HtmlBlock 会把没输完的标签转义成 &#60; / &#62;，识别时需要同时兼容原始与转义两种形式。
 * 注意：只兼容 &#60;，用户主动转义的 \<svg 会被转成 &lt;svg，不参与识别。
 */
const OPEN_BRACKET = '(?:<|&#0*60;)';
const CLOSE_BRACKET = '(?:>|&#0*62;)';

// 标签名后面必须是空白、/、> 或已经到结尾（流式输入时可能只输到 <svg）
const SVG_TAG_REG = new RegExp(`${OPEN_BRACKET}(\\/?)svg(?=[\\s/>]|$)`, 'gi');
const ESCAPED_CLOSE_BRACKET_REG = /^&#0*62;/;

/**
 * 从标签名之后开始找标签自身的结束位置，跳过引号内的内容
 * @param {string} str
 * @param {number} from 标签名之后的位置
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
    if (char === '&') {
      const escaped = ESCAPED_CLOSE_BRACKET_REG.exec(str.slice(i, i + 16));
      if (escaped) {
        return i + escaped[0].length;
      }
    }
  }
  return -1;
}

/**
 * 扫描字符串中的 svg 起始/结束标签，支持嵌套
 * @param {string} str
 * @returns {{ type: 'begin' | 'end', index: number, end: number }[]}
 *   index：标签的起始位置；end：标签自身的结束位置（不含），-1 表示标签还没闭合
 */
export function scanSvgTags(str) {
  const tags = [];
  SVG_TAG_REG.lastIndex = 0;
  let match;
  while ((match = SVG_TAG_REG.exec(str)) !== null) {
    const end = findTagEnd(str, match.index + match[0].length);
    tags.push({ type: match[1] ? 'end' : 'begin', index: match.index, end });
    // 标签内部不再参与扫描，避免属性值里出现的 <svg / </svg 被误判
    if (end !== -1) {
      SVG_TAG_REG.lastIndex = end;
    }
  }
  return tags;
}

/**
 * 流式输入到 </svg 时，结尾残留的不完整结束标签
 */
export const SVG_PARTIAL_END_TAG_REG = new RegExp(`${OPEN_BRACKET}\\/s(?:v(?:g\\s*)?)?$`, 'i');

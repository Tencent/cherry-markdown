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

import { hashHex } from './hash';
import { convertHTMLNumberToName, unescapeHTMLSpecialChar } from './sanitize';
import { getImageRule, PUNCTUATION } from './regexp';
import { replaceInlineCode } from './inlineCode';
import { imageDescription } from './image';

// Cherry 在预处理前转义了用户输入的 ~ 和 $。只消费本轮实际登记的替换键，
// 不解析 Hook 编号、签名、嵌套类型或行数。
const tokens = /~~[^~$\s]+\$|!\[/g;

// 本次加载的预览共用前缀，跨渲染缓存仍然有效，用户自定义的同名属性不参与定位和清理。
const markerPrefix = `md-${Math.random().toString(36).slice(2)}-`;
const markerAttribute = new RegExp(`(<img\\b[^>]*?) data-cherryimg="${markerPrefix}[0-9a-f]{16}"`, 'g');

export const stripImageMarkers = (html) => html.replace(markerAttribute, '$1');
export const markdownImages = (dom) => Array.from(dom.querySelectorAll(`img[data-cherryimg^="${markerPrefix}"]`));

// 原始地址只留摘要，回调改写 URL 后仍能校验渲染顺序。
export function imageKey(url) {
  return markerPrefix + hashHex(unescapeHTMLSpecialChar(convertHTMLNumberToName(url)));
}

/**
 * alt 跨行（软换行）时把换行连同两侧空白合成一个空格，
 * 否则换行会留在 alt 属性里，之后被段落处理成 `<br>`
 * @param {string} alt
 * @returns {string}
 */
export function joinAltLines(alt) {
  return typeof alt === 'string' && alt.indexOf('\n') !== -1 ? alt.replace(/[ \t]*\n[ \t]*/g, ' ') : alt;
}

const escapedPunctuation = new RegExp(`\\\\(${PUNCTUATION})`, 'g');

// 来源由当前预览提供，写入前复核图片描述。
function matchesDescription(source, target, description, inlineCode, emoji) {
  const alt = source.slice(target.from, target.to);
  let text = joinAltLines(alt.replace(/\n(?:[ \t]*>)+/g, '\n'));
  if (inlineCode) text = replaceInlineCode(text, (code, width) => `<code>${code.slice(width, -width)}</code>`);
  const renderedAlt = unescapeHTMLSpecialChar(convertHTMLNumberToName(text.replace(escapedPunctuation, '$1')));
  if (imageDescription(renderedAlt) === description) return true;
  // 只复用内置 Unicode 转换，校验时不能再次执行用户的渲染回调。
  if (!emoji?.options.useUnicode || emoji.options.customHandled) return false;
  return imageDescription(emoji.makeHtml(renderedAlt)) === description;
}

// 只在预处理期间接收 Hook 的替换和定义信息。
export class ImageSourceTracker {
  constructor(source, encode = (value) => value) {
    this.encode = encode;
    this.source = source;
    this.hidden = new Map();
    this.inlineCodes = new Map();
    this.cursor = 0;
    this.notes = new Map();
  }

  recordPlaceholder(key, text) {
    if (this.ranges || this.conflict) return;
    if (text.startsWith('`')) {
      if (/[[\]\n]/.test(text)) this.needsCodeMask = true;
      if (!text.includes('\n')) this.inlineCodes.set(text, key);
    }
    let count = 0;
    if (text.includes('![') || text.includes('~~')) {
      for (const [token] of text.matchAll(tokens)) count += token === '![' ? 1 : this.hidden.get(token) || 0;
    }
    // 同一键的隐藏数量必须一致（包括 0），否则不同位置的偏差可能相互抵消。
    const previous = this.hidden.get(key);
    if (previous !== undefined && previous !== count) this.conflict = true;
    this.hidden.set(key, count);
  }

  // 在脚注重排前对齐源码起点。偏移仅保存在本次渲染中，不进入 HTML 缓存。
  capture(text) {
    if (this.ranges) return;
    this.ranges = [];
    this.beforeNotes = text;
    if (this.conflict) return;
    const positions = new Map();
    const starts = this.source.matchAll(/!\[/g);
    for (const { 0: token, index } of text.matchAll(tokens)) {
      if (token === '![') {
        const start = starts.next().value;
        if (!start) return;
        positions.set(start.index, index);
      } else {
        const count = this.hidden.get(token) || 0;
        for (let i = 0; i < count; i += 1) if (starts.next().done) return;
      }
    }
    if (!starts.next().done) return;
    // 只允许实际通过预处理的起点参与图片规则。
    let content = this.source.replace(/!\[/g, (value, from) => (positions.has(from) ? value : '..'));
    // 行内代码可跨行，但不能跨过已确认的图片起点。等长遮蔽代码内的方括号和换行。
    if (this.needsCodeMask) {
      content = content
        .split('![')
        .map((part) => replaceInlineCode(part, (code) => code.replace(/[[\]\n]/g, '.')))
        .join('![');
    }
    for (const match of content.matchAll(getImageRule({ source: true }).reg)) {
      const [, prefix, alt, url] = match;
      if (url === undefined) continue;
      const start = match.index + prefix.length;
      const from = start + 2;
      const to = from + alt.length;
      let address = url;
      if (url.includes('`')) {
        // 取未遮蔽的地址，按引擎的转义规则查找本轮行内代码占位符。
        const offset = content.indexOf('(', to) + 1;
        const raw = this.source.slice(offset, offset + url.length);
        address = replaceInlineCode(raw, (code) => this.inlineCodes.get(this.encode(code)) ?? code);
      }
      this.ranges.push({ offset: positions.get(start), from, to, key: imageKey(address) });
    }
    this.valid = true;
  }

  recordFootnote(text, key, offset, length) {
    this.capture(text);
    this.notes.set(key, this.exclude(offset, offset + length));
  }

  numberFootnote(key, num) {
    for (const item of this.notes.get(key) || []) item.note = String(num);
  }

  recordReference(text, offset, match, rule) {
    if (this.referenceRule || !match.includes('![')) return;
    this.capture(text);
    // 脚注重排后偏移已变，预处理结束时在原坐标上复用一次引用规则。
    if (text !== this.beforeNotes) {
      this.referenceRule = rule;
      return;
    }
    this.exclude(offset, offset + match.length);
  }

  finish(text) {
    this.capture(text);
    if (this.referenceRule) {
      this.cursor = 0;
      for (const { index, 0: match } of this.beforeNotes.matchAll(this.referenceRule)) {
        this.exclude(index, index + match.length);
      }
    }
    return this.valid ? new ImageSource(this.source, this.ranges) : null;
  }

  // 定义区间不属于正文。仅脚注会重新渲染，保留最后一次定义用于编号。
  exclude(from, to) {
    const ranges = [];
    while (this.cursor < this.ranges.length && this.ranges[this.cursor].offset < to) {
      const item = this.ranges[this.cursor];
      this.cursor += 1;
      if (item.offset >= from && !item.note) {
        item.note = true;
        ranges.push(item);
      }
    }
    return ranges;
  }
}

// 预览只保留源码与定位范围，不持有占位符、脚注缓存或中间文本。
export class ImageSource {
  constructor(source, ranges) {
    this.source = source;
    this.ranges = ranges;
  }

  get(source, number, nodes, index, inlineCode, emoji) {
    if (this.source !== source) return;
    const ranges = this.ranges.filter((item) => item.note === number);
    // 范围与实际渲染的整组图片逐项核对，不能仅凭同地址图片的数量推断。
    if (ranges.length !== nodes.length || ranges.some((range, i) => range.key !== nodes[i].dataset.cherryimg)) return;
    const target = ranges[index];
    if (!target) return;
    const description = imageDescription(nodes[index].alt);
    if (!matchesDescription(source, target, description, inlineCode, emoji)) return;
    return { from: target.from, to: target.to, description };
  }
}

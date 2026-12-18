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
import { sanitizer } from '@/Sanitizer';
import { escapeHTMLSpecialChar } from '@/utils/sanitize';
import { protectLongLines } from '@/utils/regexp';
import ParagraphBase from '@/core/ParagraphBase';
import { prependLineFeedForParagraph } from '@/utils/lineFeed';
import { scanSvgTags } from '@/utils/svgTag';

// 在清洗器解码实体后检查引用，避免影响 Markdown 图片和普通 HTML 链接。
const SVG_URL_ATTR = /^(?:style|fill|stroke|filter|clip-path|mask|cursor|marker(?:-start|-mid|-end)?|color-profile)$/i;
const LOCAL_URL = /url\(\s*(['"]?)#[^\s()'"\\]+\1\s*\)/gi;

sanitizer.addHook('afterSanitizeAttributes', (node) => {
  if (node.namespaceURI !== 'http://www.w3.org/2000/svg') return;
  for (const { name, value } of Array.from(node.attributes)) {
    if (/^(?:href|xlink:href|src|xml:base)$/i.test(name)) {
      if (!value.trim().startsWith('#') || name === 'xml:base') node.removeAttribute(name);
    } else if (SVG_URL_ATTR.test(name)) {
      // CSS 转义和注释可能隐藏资源函数。仅允许本地 url(#id)，包括带引号的形式。
      const rest = value.replace(LOCAL_URL, '');
      if (/\\|\/\*|(?:url|image|image-set|src|var)\s*\(/i.test(rest)) node.removeAttribute(name);
    }
  }
});

// 屏蔽样式或脚本中的左尖括号，保留标签偏移和行数。
function maskRawTags(str, indices) {
  let clean = '';
  let from = 0;
  for (const index of indices) {
    clean += `${str.slice(from, index)} `;
    from = index + 1;
  }
  return clean + str.slice(from);
}

// 行首前缀：svg 前面只有换行和缩进（全文开头也算行首）
const LINE_START_PREFIX_REG = /(?:^|\n)(\n*)[ \t]*$/;
const HAS_SVG_TAG_REG = /<svg(?=[\s/>]|$)/i;

/**
 * svg语法
 */
export default class Svg extends ParagraphBase {
  static HOOK_NAME = 'svg';

  constructor() {
    super({ needCache: true });
  }

  /**
   * 沿用列表、链接和图片的匹配规则，只记录需要改变默认块级判断的 SVG 起点。
   * @param {string} str
   * @param {{ start: number, end: number }[]} ranges
   */
  $getContexts(str, ranges) {
    const contexts = new Map();
    const { paragraph, sentence } = this.$engine.hooks;
    if (/\n[ \t]+<svg/i.test(str)) {
      const list = paragraph.find((hook) => hook.getName() === 'list');
      if (list?.RULE?.reg) {
        for (const block of `${str}~0`.matchAll(list.RULE.reg)) {
          for (const indent of block[0].matchAll(/\n[ \t]+(?=<svg[\s/>])/gi)) {
            contexts.set(block.index + indent.index + indent[0].length, 'inline');
          }
        }
      }
    }
    if (!ranges.length || !str.includes('[')) return contexts;
    // 将已扫描的最外层图形视为单个行内元素。图内的换行、长行和方括号不参与链接匹配。
    let masked = '';
    let cursor = 0;
    for (const { start, end } of ranges) {
      masked += `${str.slice(cursor, start)}~svg${start}~`;
      cursor = end;
    }
    const { safeStr } = protectLongLines(masked + str.slice(cursor));
    const link = sentence.find((hook) => hook.getName() === 'link');
    const image = sentence.find((hook) => hook.getName() === 'image');
    const mark = (rule, isImage) => {
      for (const match of safeStr.matchAll(rule)) {
        const labelEnd = match[1].length + 1 + match[2].length;
        for (const svg of match[0].matchAll(/~svg(\d+)~/g)) {
          contexts.set(Number(svg[1]), isImage || svg.index >= labelEnd ? 'literal' : 'inline');
        }
      }
    };
    if (link?.RULE?.reg) mark(link.RULE.reg, false);
    if (image?.RULE?.reg && str.includes('![')) mark(image.RULE.reg, true);
    return contexts;
  }

  /**
   * 将完整图形、渐进帧或中断的源码放进缓存
   * @param {string} str markdown 源码
   * @param {number} beginIndex svg 起始标签的位置
   * @param {number} endIndex svg 结束标签之后的位置
   * @param {number} cursor 上一个 svg 消费到的位置
   * @param {string} [context] 外层 Markdown 语法
   * @param {boolean} [fallback] 已离开未闭合图形，按源码展示
   * @returns {{ start: number, text: string }} start：本次替换片段的起始位置；text：替换后的内容
   */
  $cacheSvg(str, beginIndex, endIndex, cursor, context, fallback = false) {
    const source = str.slice(beginIndex, endIndex);
    if (context === 'literal') {
      const sign = `${ParagraphBase.IN_PARAGRAPH_CACHE_KEY_PREFIX}literal_${this.$engine.hash(source)}`;
      return {
        start: beginIndex,
        text: this.pushCache(escapeHTMLSpecialChar(source), sign, this.getLineCount(source, '')),
      };
    }
    // 此缓存会在 HtmlBlock 清洗后恢复，完整图形和渐进帧均需在入缓存前清洗。
    // 只有正文恢复时才会单独缓存裸起始标签。
    if (/^<svg\s*>$/i.test(source)) return { start: beginIndex, text: `&lt;${source.slice(1, -1)}&gt;` };
    const svg = fallback
      ? `<code class="language-svg">${escapeHTMLSpecialChar(source)}</code>`
      : sanitizer.sanitize(source, { USE_PROFILES: { svg: true }, FORBID_TAGS: ['style'] });
    const prefix = str.slice(0, beginIndex).match(LINE_START_PREFIX_REG);
    if (prefix && context !== 'inline') {
      // 行首 svg（前面有换行或处于全文开头）：按段落处理，独占一块
      const start = Math.max(cursor, beginIndex - prefix[0].length);
      const match = str.slice(start, endIndex);
      // 行数需要把 svg 内部的换行一起算上
      const lineCount = this.getLineCount(source, prefix[1]);
      // 计算签名，签名可能会重复，符合预期
      const sign = this.$engine.hash(`${fallback ? 'svg-source' : 'svg'}${match}`);
      const content = fallback ? `<pre>${svg}</pre>` : svg;
      // lineCount 必须传给 pushCache，否则缓存块按 0 行统计，其后段落的行号会整体偏移
      const placeHolder = this.pushCache(
        `<div data-sign="${sign}" data-lines="${lineCount}">${content}</div>`,
        sign,
        lineCount,
      );
      return { start, text: prependLineFeedForParagraph(match, placeHolder) };
    }
    // 行内 svg（前面没有换行）：走段落内缓存，占位符会留在段落里由 Paragraph 包进 <p>，svg 可与文字同行
    const lineCount = this.getLineCount(source, '');
    const sign = this.$engine.hash(`svg${svg}`);
    return {
      start: beginIndex,
      text: this.pushCache(svg, `${ParagraphBase.IN_PARAGRAPH_CACHE_KEY_PREFIX}svg_${sign}`, lineCount),
    };
  }

  beforeMakeHtml(str) {
    if (!HAS_SVG_TAG_REG.test(str)) {
      return str;
    }
    const { global, syntax } = this.$engine.$cherry.options.engine;
    const autoClose = syntax.svg && (global.flowSessionContext || syntax.svg.selfClosing);
    const ranges = [];
    let depth = 0;
    // 最外层 svg 的起始标签，depth 回到 0 时即为它的结束标签
    let outerBegin = null;
    let partial = -1;
    // 引擎可能追加一个换行。其余差异（编码、行内光标、其他 Hook）均需重新定位标签。
    const cached = this.$engine.svgFrame;
    const reuse =
      autoClose && cached && (cached.source === str || (str.endsWith('\n') && cached.source === str.slice(0, -1)));
    const frame = reuse ? cached : {};
    const tags = frame.tags ?? scanSvgTags(str, autoClose, frame);
    const original = str;
    if (frame.raw) str = maskRawTags(str, frame.raw);
    for (const tag of tags) {
      if (tag.end === -1) {
        // 只截断图内的残片或未写完的根标签，保留图外的注释等内容。
        if (depth || tag.type === 'begin') partial = tag.index;
        break;
      }
      if (tag.type === 'begin') {
        if (depth === 0) {
          outerBegin = tag;
        }
        depth += 1;
        continue;
      }
      if (depth === 0) {
        // 多余的结束标签，直接忽略
        continue;
      }
      if (tag.type === 'recover') {
        // 正文边界结束所有未闭合层，保留中断位置之前的原始源码。
        depth = 0;
      } else {
        depth -= 1;
      }
      if (depth > 0) {
        continue;
      }
      // 只记录最外层范围，链接匹配和缓存共用同一轮扫描结果。
      ranges.push({
        start: outerBegin.index,
        end: tag.end,
        fallback: global.flowSessionContext && tag.type === 'recover',
      });
      outerBegin = null;
    }
    // 最后一帧保留未写完的属性和图元。自动隐藏光标时仍走渐进绘制。
    const newline = str.endsWith('\n') ? '\n' : '';
    if (autoClose && this.$engine.finalizedMarkdown !== undefined && (outerBegin || partial >= 0)) {
      ranges.push({ start: outerBegin?.index ?? partial, end: str.length - newline.length, fallback: true });
      outerBegin = null;
      partial = -1;
    }
    const contexts = this.$getContexts(str, ranges);
    let result = '';
    let cursor = 0;
    for (const range of ranges) {
      const { start, text } = this.$cacheSvg(
        range.fallback ? original : str,
        range.start,
        range.end,
        cursor,
        contexts.get(range.start),
        range.fallback,
      );
      result += str.slice(cursor, start) + text;
      cursor = range.end;
    }
    if (!autoClose || (!outerBegin && partial < 0)) {
      return result + str.slice(cursor);
    }

    // 引擎追加的换行留在图外，避免改变 <text> 的内容。
    if (!outerBegin) return result + str.slice(cursor, partial) + newline;

    const end = partial < 0 ? str.length - newline.length : partial;
    const preview = str.slice(0, end) + '</svg>'.repeat(depth);
    const { start, text } = this.$cacheSvg(
      preview,
      outerBegin.index,
      preview.length,
      cursor,
      contexts.get(outerBegin.index),
    );
    return result + str.slice(cursor, start) + text + newline;
  }

  rule() {
    const ret = {
      begin: '',
      end: '',
      content: '',
    };
    /**
     * 实际渲染走 beforeMakeHtml 里的 scanSvgTags（支持嵌套 svg、属性值里的 >、</svg > 等），
     * 这里只保留一个用于 test() 的简单规则
     */
    ret.reg = HAS_SVG_TAG_REG;
    return ret;
  }
}

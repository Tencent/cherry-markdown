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
import ParagraphBase from '@/core/ParagraphBase';
import { escapeHTMLSpecialChar, isValidScheme } from '@/utils/sanitize';

// 流式输入会累积全文，避免未锚定的前缀正则从每个位置重复扫描。
// 标签中的 [ 保留为内容；未闭合 URL 可以跨行，遇到 ) 才失效。
function findUnclosedLink(str, media = false) {
  let label = null;
  let unclosed = null;
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (char === ')') {
      unclosed = null;
    }
    if (char === '\n') {
      label = null;
    } else if (char === ']') {
      if (label && !unclosed && (str[i + 1] === '(' || i === str.length - 1)) {
        unclosed = { ...label, contentEnd: i, urlStart: i };
      }
      label = null;
    } else if (char === '[' && !label) {
      let index = i;
      let type = '';
      if (media) {
        if (str[i - 1] === '!') {
          index = i - 1;
        } else if (i >= 6 && str.slice(i - 6, i) === '!video') {
          index = i - 6;
          type = 'video';
        } else if (i >= 6 && str.slice(i - 6, i) === '!audio') {
          index = i - 6;
          type = 'audio';
        } else {
          continue;
        }
      }
      label = { index, type, contentStart: i + 1, contentEnd: str.length, urlStart: str.length };
    }
  }
  const match = unclosed || label;
  return match
    ? {
        index: match.index,
        type: match.type,
        content: str.slice(match.contentStart, match.contentEnd),
        url: str.slice(match.urlStart),
      }
    : null;
}

/**
 * 外层 HtmlBlock 会把没输完的标签转义成 &#60;xxx，识别时需要同时兼容原始与转义两种形式。
 * 注意：只兼容 &#60;，用户主动转义的 \<svg 会被转成 &lt;svg，不参与识别。
 */
const OPEN_BRACKET = '(?:<|&#0*60;)';
const CLOSE_BRACKET = '(?:>|&#0*62;)';

/**
 * 找到最后一个未闭合的 <svg 起始标签
 * @param {string} str markdown 内容
 * @returns {{ index: number, content: string } | null} index：起始标签的位置；content：起始标签之后的内容
 */
function findUnclosedSvg(str) {
  // 起始标签名后面必须是空白、/、> 或已经到结尾（流式输入时可能只输到 <svg）
  const svgBeginReg = new RegExp(`${OPEN_BRACKET}svg(?=[\\s/>]|$)`, 'gi');
  // 结束标签必须已经输完，流式输入到 </svg 时仍视为未闭合
  const svgEndReg = new RegExp(`${OPEN_BRACKET}\\/svg\\s*${CLOSE_BRACKET}`, 'gi');
  let beginIndex = -1;
  let endIndex = -1;
  let match;
  while ((match = svgBeginReg.exec(str)) !== null) {
    beginIndex = match.index;
  }
  while ((match = svgEndReg.exec(str)) !== null) {
    endIndex = match.index;
  }
  if (beginIndex === -1 || beginIndex < endIndex) {
    return null;
  }
  const tail = str.slice(beginIndex);
  // 起始标签自身还没输入完时，svg 内还没有任何元素
  const startTag = tail.match(new RegExp(`^${OPEN_BRACKET}svg(?=[\\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>`, 'i'));
  return {
    index: beginIndex,
    content: startTag ? tail.slice(startTag[0].length) : '',
  };
}

// 流式输入到 </svg 时，结尾残留的不完整结束标签，兜底补全前需要先去掉
const PARTIAL_SVG_END_TAG_REG = new RegExp(`${OPEN_BRACKET}\\/s(?:v(?:g\\s*)?)?$`, 'i');

/**
 * AI 流式输出场景，自动闭合语法，避免语法被截断，涉及语法：
 * - 加粗、斜体
 * - 图片、音频、视频
 * - 超链接
 * - html 块（目前只支持 svg 标签）
 */
export default class AiFlowAutoClose extends ParagraphBase {
  static HOOK_NAME = 'aiFlowAutoClose';
  constructor({ config, cherry }) {
    super({ needCache: false });
    this.$cherry = cherry;
  }

  // 自动补全最后一行的加粗、斜体语法
  $dealEmphasis(str) {
    if (
      (!!this.$cherry.options.engine.syntax.fontEmphasis &&
        this.$cherry.options.engine.syntax.fontEmphasis.selfClosing) ||
      this.$cherry.options.engine.global.flowSessionContext
    ) {
    } else {
      return str;
    }
    let $str = str;
    // 自动补全最后一行的加粗、斜体语法
    if (/(^|\n)[^\n]*\*{1,3}[^\n]*$/.test($str) && $str.match(/(^|\n)([^\n]+)$/)) {
      // 处理公式里有*号的情况
      $str = $str.replace(/(~D{1,2})([^\n]+?)\1/g, (match, begin, content) => {
        return `${begin}${content.replace(/\*/g, 'Σ*CONTENT*TMP')}${begin}`;
      });
      const lastLineStr = $str.match(/(^|\n)([^\n]+)$/)[2].split(/(\*{1,3})/g);
      const emphasis = [];
      for (let i = 0; i < lastLineStr.length; i++) {
        // 判断是否命中无序列表语法（用* 也可表示无序列表）
        if (i === 1 && lastLineStr[i] === '*' && lastLineStr[i + 1] && /^\s+/.test(lastLineStr[i + 1])) {
          continue;
        }
        if (/\*{1,3}/.test(lastLineStr[i])) {
          const current = lastLineStr[i];
          if (emphasis.length <= 0) {
            emphasis.push(current);
          } else {
            if (emphasis[emphasis.length - 1] === current) {
              emphasis.pop();
            } else {
              emphasis.push(current);
            }
          }
        }
      }
      // 只剩一个未配对的，表示最后没有*
      if (emphasis.length === 1) {
        // 如果最后是*，则去掉
        if (/\*\s*$/.test($str)) {
          $str = $str.replace(/\*+\s*$/, '');
        } else {
          $str = $str.replace(/(\*{1,3})(\s*)([^*\n]+?)$/, '$1$2$3$2$1');
        }
      }
      // 剩两个未配对的，表示最后有未配对的*
      if (emphasis.length === 2) {
        $str = $str.replace(/(\*{1,3})(\s*)([^*\n]+?)\*{0,2}$/, '$1$2$3$2$1');
      }
      $str = $str.replace(/(~D{1,2})([^\n]+?)\1/g, (match, begin, content) => {
        return `${begin}${content.replace(/Σ\*CONTENT\*TMP/g, '*')}${begin}`;
      });
    }
    return $str;
  }

  // 自动补全最后一行的图片、音频、视频语法
  dealMedia(str) {
    if (
      (!!this.$cherry.options.engine.syntax.image && this.$cherry.options.engine.syntax.image.selfClosing) ||
      this.$cherry.options.engine.global.flowSessionContext
    ) {
    } else {
      return str;
    }
    const selfClosingRender =
      !!this.$cherry.options.engine.syntax.image && this.$cherry.options.engine.syntax.image.selfClosingRender
        ? this.$cherry.options.engine.syntax.image.selfClosingRender
        : false;
    const match = findUnclosedLink(str, true);
    if (!match) {
      return str;
    }
    const { index, type, content, url } = match;
    let ret = '';
    const targetType = /(video|audio)/.test(type) ? type : 'img';
    if (typeof selfClosingRender === 'function') {
      const urlFix = url ? url.replace(/^\(/, '') : '';
      ret = selfClosingRender(targetType, content, urlFix);
    }
    if (ret) {
      return `${str.slice(0, index)}${ret}`;
    }
    return `${str.slice(0, index)}<${targetType} src></${targetType}>`;
  }

  // 自动补全未闭合的 html 块，目前只支持 svg 标签
  dealHtmlBlock(str) {
    const svgSyntax = this.$cherry.options.engine.syntax.svg;
    if ((!!svgSyntax && svgSyntax.selfClosing) || this.$cherry.options.engine.global.flowSessionContext) {
    } else {
      return str;
    }
    const match = findUnclosedSvg(str);
    console.log(match);
    if (!match) {
      return str;
    }
    const { index, content } = match;
    // svg 还不完整时统一展示 loading 图，避免渲染出残缺的图形
    const selfClosingRender = !!svgSyntax && svgSyntax.selfClosingRender ? svgSyntax.selfClosingRender : false;
    let ret = '';
    if (typeof selfClosingRender === 'function') {
      // 渲染器拿到的是 svg 内部已输入的内容，去掉结尾残留的不完整结束标签
      ret = selfClosingRender(content.replace(PARTIAL_SVG_END_TAG_REG, ''));
    }
    if (ret) {
      return `${str.slice(0, index)}${ret}`;
    }
    // 未配置 loading 渲染器时兜底补全结束标签，保证结构合法
    return `${str.replace(PARTIAL_SVG_END_TAG_REG, '')}</svg>`;
  }

  // 自动补全最后一行的链接语法
  dealLink(str) {
    if (
      (!!this.$cherry.options.engine.syntax.link && this.$cherry.options.engine.syntax.link?.selfClosing) ||
      this.$cherry.options.engine.global.flowSessionContext
    ) {
    } else {
      return str;
    }
    const match = findUnclosedLink(str);
    if (!match) {
      return str;
    }
    const { index, content, url } = match;
    const before = str.slice(0, index);
    const urlFix = url ? url.replace(/^(\]\(|\])/, '') : '';
    if (!isValidScheme(urlFix)) {
      return `${before}<span>${escapeHTMLSpecialChar(content)}</span>`;
    }
    return `${before}<a href="${escapeHTMLSpecialChar(urlFix)}">${escapeHTMLSpecialChar(content)}</a>`;
  }

  makeHtml(str, sentenceMakeFunc) {
    const lastN = /\n$/.test(str) ? '\n' : '';
    let $str = str.replace(/\n$/, '');
    // 判断是否有虚拟光标
    const flowCursor = /CHERRYFLOWSESSIONCURSOR([*_~^]*)$/.test($str) ? 'CHERRYFLOWSESSIONCURSOR' : '';
    $str = $str.replace(/CHERRYFLOWSESSIONCURSOR([*_~^]*)$/g, '$1');
    // 自动补全最后一行的加粗、斜体语法
    $str = this.$dealEmphasis($str);
    // 自动补全最后一行的图片、音频、视频语法
    $str = this.dealMedia($str);
    // 自动补全未闭合的 html 块（目前只支持 svg 标签）
    $str = this.dealHtmlBlock($str);
    // 自动补全最后一行的链接语法
    $str = this.dealLink($str);
    $str = $str + flowCursor + lastN;
    return $str;
  }
}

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
import { getInlineCodeReg, escapedBacktick } from '@/shared/inline-code';
import ParagraphBase from '@/core/ParagraphBase';
import { highlightCode } from '@/utils/prism';
import { escapeHTMLAttribute, escapeHTMLSpecialChar } from '@/utils/sanitize';
import {
  getTableRule,
  getCodeBlockRule,
  getInlineCodeReg,
  scanCodeFences,
  INDENTED_CODE_REG,
  getCodeBlockLanguage,
  normalizeFenceQuote,
  isIndentedQuoteFence,
} from '@/utils/regexp';
import { prependLineFeedForParagraph } from '@/utils/lineFeed';

const FLOW_CURSOR = 'CHERRYFLOWSESSIONCURSOR';

// 只处理同层引用末行正在输入的结束标记，保留更长的合法围栏。
function getQuotedFenceEnd(last, openFence, closingFence) {
  if (!last?.includes(FLOW_CURSOR)) return;

  const line = last.replace(FLOW_CURSOR, '');
  const match = line.match(/^((?:>[ \t]*)+)([^> \t]+)[ \t]*$/);
  if (!match) return;

  const { blockQuote, unit, count } = openFence;
  const [, quote, marker] = match;
  if (!marker.startsWith(unit) || normalizeFenceQuote(quote) !== normalizeFenceQuote(blockQuote)) return;
  if (isIndentedQuoteFence(quote, blockQuote)) return;
  const length = marker.length / unit.length;
  if (marker !== unit.repeat(length)) return;
  return length < count ? closingFence : line;
}

const CUSTOM_WRAPPER = {
  figure: 'figure',
};

export default class CodeBlock extends ParagraphBase {
  static HOOK_NAME = 'codeBlock';
  static inlineCodeCache = {};

  constructor({ externals, config, cherry }) {
    super({ needCache: true });
    CodeBlock.inlineCodeCache = {};
    this.customLang = [];
    this.customParser = {};
    this.lineNumber = config.lineNumber; // 是否显示行号
    this.copyCode = config.copyCode; // 是否显示“复制”按钮
    this.expandCode = config.expandCode; // 是否显示“展开”按钮
    this.editCode = config.editCode; // 是否显示“编辑”按钮
    this.changeLang = config.changeLang; // 是否显示“切换语言”按钮
    this.selfClosing = config.selfClosing; // 自动闭合，为true时，当md中有奇数个```时，会自动在md末尾追加一个```
    this.mermaid = config.mermaid; // mermaid的配置，目前仅支持格式设置，svg2img=true 展示成图片，false 展示成svg
    this.indentedCodeBlock = typeof config.indentedCodeBlock === 'undefined' ? true : config.indentedCodeBlock; // 是否支持缩进代码块
    this.INLINE_CODE_REGEX = getInlineCodeReg();
    if (config && config.customRenderer) {
      this.customLang = Object.keys(config.customRenderer).map((lang) => lang.toLowerCase());
      Object.keys(config.customRenderer).forEach((lang) => {
        this.customParser[lang.toLowerCase()] = config.customRenderer[lang];
      });
    }
    this.customHighlighter = config.highlighter;
    this.$cherry = cherry;
    this.needCleanFlowCursor =
      cherry?.options?.engine?.global?.flowSessionContext && cherry?.options?.engine?.global?.flowSessionCursor;
    this.showInlineColor =
      cherry?.options?.engine?.syntax?.inlineCode?.showColor !== undefined
        ? cherry.options.engine.syntax.inlineCode.showColor
        : true; // 是否在行内代码为颜色值时展示颜色指示
  }

  afterMakeHtml(html) {
    return this.restoreCache(html);
  }

  $codeReplace($codeSrc, $lang, sign, lines) {
    let $code = $codeSrc.replace(/~X/g, '\\`');
    $code = this.renderCodeBlock($code, $lang, sign, lines);
    $code = $code.replace(/\\/g, '\\\\');
    return $code;
  }

  // 渲染特定语言代码块
  parseCustomLanguage(lang, codeSrc, props) {
    const engine = this.customParser[lang];
    if (!engine || typeof engine.render !== 'function') {
      return false;
    }
    const tag = CUSTOM_WRAPPER[engine.constructor.TYPE] || 'div';
    const sizeStyle = props.mermaidSizeAttrs ? ` style="${props.mermaidSizeAttrs}"` : '';
    const alignClass = props.mermaidAlignClass ? ` class="${props.mermaidAlignClass}"` : '';
    const escapedLang = escapeHTMLSpecialChar(lang);
    const showSourceToolbar = lang === 'mermaid' && this.mermaid && this.mermaid.showSourceToolbar;
    // 提前计算源码 HTML 并缓存，避免每次 addContainer/updateCache 调用时重复生成
    const $codeSrc = this.needCleanFlowCursor ? codeSrc.replace(FLOW_CURSOR, '') : codeSrc;
    const cachedSourceHtml = showSourceToolbar ? this.$codeReplace($codeSrc, lang, props.sign, props.lines) : '';
    const containerAttrs = { tag, escapedLang, props, sizeStyle, alignClass };
    const addContainer = (html) => {
      if (showSourceToolbar) {
        return this.$buildMermaidSourceToolbarContainer(containerAttrs, html, cachedSourceHtml);
      }
      return `<${tag} data-sign="${props.sign}" data-type="${escapedLang}" data-lines="${props.lines}"${sizeStyle}${alignClass}>${html}</${tag}>`;
    };
    let html = '';
    if (lang === 'all') {
      html = engine.render($codeSrc, props.sign, this.$engine, props.lang);
    } else {
      html = engine.render($codeSrc, props.sign, this.$engine, {
        mermaidConfig: this.mermaid,
        showSourceToolbar,
        updateCache: (cacheCode) => {
          const containerHtml = this.cacheAndGetData(props.sign, () => addContainer(cacheCode), 2000, -300, true);
          this.pushCache(containerHtml, props.sign, props.cacheLines ?? props.lines);
        },
        fallback: () => this.$codeReplace($codeSrc, lang, props.sign, props.lines),
      });
    }
    if (!html) {
      return false;
    }
    return addContainer(html);
  }

  /**
   * 构建带有源码/预览切换工具栏的 mermaid 容器
   * @param {object} attrs 容器属性 { tag, escapedLang, props, sizeStyle, alignClass }
   * @param {string} previewHtml 预览区的 HTML 内容
   * @param {string} sourceCodeHtml 源码区的 HTML 内容（已预先生成）
   * @returns {string} 带工具栏的完整 HTML
   */
  $buildMermaidSourceToolbarContainer(attrs, previewHtml, sourceCodeHtml) {
    const { tag, escapedLang, props, sizeStyle, alignClass } = attrs;
    const locale = this.$cherry.getLocales();
    const previewText = locale.mermaidPreview || 'Preview';
    const sourceText = locale.mermaidSource || 'Source';
    // header 区域
    const header =
      `<div class="cherry-mermaid-source-toolbar">` +
      `<div class="cherry-mermaid-source-toolbar-switch">` +
      `<div class="cherry-mermaid-source-toolbar-tab active" data-mode="preview">${previewText}</div>` +
      `<div class="cherry-mermaid-source-toolbar-tab" data-mode="source">${sourceText}</div>` +
      `<div class="cherry-mermaid-source-toolbar-slider"></div>` +
      `</div>` +
      `</div>`;
    // 内容区域：各面板通过 data-mode 与 tab 关联
    const body =
      `<div class="cherry-mermaid-source-toolbar-panel active" data-mode="preview">${previewHtml}</div>` +
      `<div class="cherry-mermaid-source-toolbar-panel" data-mode="source">${sourceCodeHtml}</div>`;
    return `<${tag} data-sign="${props.sign}" data-type="${escapedLang}" data-lines="${props.lines}"${sizeStyle}${alignClass}>${
      header
    }${body}</${tag}>`;
  }

  // 修复渲染行号时打散的标签
  fillTag(lines) {
    const tagStack = []; // 存储未闭合标签
    return lines.map((rawLine) => {
      if (!rawLine) return '';
      let line = rawLine;
      // 补全上一行未闭合标签
      while (tagStack.length) {
        const tag = tagStack.pop();
        line = `${tag}${line}`;
      }
      // 计算未闭合标签
      const tags = line.match(/<span class="(.+?)">|<\/span>/g);
      let close = 0;
      if (!tags) return line;
      while (tags.length) {
        const tag = tags.pop();
        if (/<\/span>/.test(tag)) close += 1;
        else if (!close) {
          tagStack.unshift(tag.match(/<span class="(.+?)">/)[0]);
        } else {
          close -= 1;
        }
      }
      // 补全未闭合标签
      for (let i = 0; i < tagStack.length; i++) {
        line = `${line}</span>`;
      }
      return line;
    });
  }

  // 渲染行号
  renderLineNumber(code) {
    if (!this.lineNumber) return code;
    let codeLines = code.split('\n');
    // 只有当最后一行为空时（即代码以换行符结尾）才移除，避免丢失实际代码行
    if (codeLines.length > 0 && codeLines[codeLines.length - 1] === '') {
      codeLines.pop();
    }
    codeLines = this.fillTag(codeLines);
    return `<span class="code-line">${codeLines.join('</span>\n<span class="code-line">')}</span>`;
  }

  /**
   * 判断内置转换语法是否被覆盖
   * @param {string} lang
   */
  isInternalCustomLangCovered(lang) {
    return this.customLang.indexOf(lang) !== -1;
  }

  /**
   * 用实际源码计算行数，用渲染内容和行数生成签名。
   * 补全的结束围栏没有源码行，不能让后续块的同步滚动和高亮多偏移一行。
   */
  computeLines(match, leadingContent, source = match) {
    const lines = this.getLineCount(source, leadingContent);
    const sign = this.$engine.hash(match.replace(/^\n+/, '') + lines);
    return {
      sign,
      lines,
    };
  }

  /**
   * 从代码块语言行中解析尺寸和对齐信息
   * 支持语法: ```mermaid #300px #200px #center
   * @param {string} lang 语言行文本
   * @returns {{ lang: string, sizeAttrs: string, alignClass: string }} 解析后的语言名、尺寸样式和对齐class
   */
  parseMermaidSize(lang) {
    const sizeRegex = /#([0-9]+(?:px|em|pt|pc|in|mm|cm|ex|%)|auto)/gi;
    const alignRegex = /#(center|right|left|float-right|float-left)/i;

    const sizes = lang.match(sizeRegex);
    const alignMatch = lang.match(alignRegex);
    const pureLang = getCodeBlockLanguage(lang);

    let sizeAttrs = '';
    if (sizes?.length > 0) {
      const [width, height] = sizes;
      if (width) {
        sizeAttrs = `width:${width.slice(1)};`;
      }
      if (height) {
        sizeAttrs += `height:${height.slice(1)};`;
      }
    }

    const alignClass = alignMatch ? `cherry-mermaid-align-${alignMatch[1]}` : '';
    return { lang: pureLang, sizeAttrs, alignClass };
  }

  /**
   * 补齐用codeBlock承载的mermaid
   * @param {string} $code
   * @param {string} $lang
   */
  appendMermaid($code, $lang) {
    let [code, lang] = [$code, $lang];
    // 临时实现流程图、时序图缩略写法
    if (/^flow([ ](TD|LR))?$/i.test(lang) && !this.isInternalCustomLangCovered(lang)) {
      const suffix = lang.match(/^flow(?:[ ](TD|LR))?$/i) || [];
      code = `graph ${suffix[1] || 'TD'}\n${code}`;
      lang = 'mermaid';
    }
    if (/^seq$/i.test(lang) && !this.isInternalCustomLangCovered(lang)) {
      code = `sequenceDiagram\n${code}`;
      lang = 'mermaid';
    }
    if (lang === 'mermaid') {
      // 8.4.8版本兼容8.5.2版本的语法
      code = code.replace(/(^[\s]*)stateDiagram-v2\n/, '$1stateDiagram\n');
      // code = code.replace(/(^[\s]*)sequenceDiagram[ \t]*\n[\s]*autonumber[ \t]*\n/, '$1sequenceDiagram\n');
    }
    return [code, lang];
  }

  /**
   * 包裹代码块，解决单行代码超出长度
   * @param {string} $code
   * @param {string} lang
   */
  wrapCode($code, lang) {
    return `<code class="language-${escapeHTMLAttribute(lang)}">${$code}</code>`;
  }

  /**
   * 使用渲染引擎处理代码块
   * @param {string} $code
   * @param {string} $lang
   * @param {string} sign
   * @param {number} lines
   */
  renderCodeBlock($code, $lang, sign, lines) {
    // 识别语言前移除流式光标，兼容带下划线和不带下划线的占位符。
    const oldLang = $lang.replace(/\s*CHERRY_?FLOW_?SESSION_?CURSOR/g, '').toLowerCase();
    let lang = oldLang;
    let cacheCode;
    if (this.customHighlighter) {
      cacheCode = this.customHighlighter($code, oldLang);
    } else {
      const highlighted = highlightCode($code, oldLang);
      lang = highlighted.language;
      cacheCode = this.renderLineNumber(highlighted.html);
    }
    const needUnExpand = this.expandCode && $code.match(/\n/g)?.length > 10; // 是否需要收起代码块
    const safeLang = escapeHTMLAttribute(lang);
    const safeOldLang = escapeHTMLAttribute(oldLang);
    const codeHtml = `<pre class="language-${safeLang}">${this.wrapCode(cacheCode, lang)}</pre>`;
    cacheCode = `<div
        data-sign="${sign}"
        data-type="codeBlock"
        data-lines="${lines}" 
        data-edit-code="${this.editCode}" 
        data-copy-code="${this.copyCode}"
        data-expand-code="${this.expandCode}"
        data-change-lang="${this.changeLang}"
        data-lang="${safeOldLang}"
        style="position:relative"
        class="${needUnExpand ? 'cherry-code-unExpand' : 'cherry-code-expand'}"
      >
      ${this.customWrapperRender(oldLang, cacheCode, codeHtml)}
      `;
    if (needUnExpand && $lang !== 'mermaid') {
      cacheCode += `<div class="cherry-mask-code-block">
        <div class="expand-btn ">
          <i class="ch-icon ch-icon-expand"></i>
        </div>
      </div>`;
    }
    cacheCode += '</div>';
    return cacheCode;
  }

  customWrapperRender(lang, code, html) {
    const customWrapperRender = this.$cherry.options.engine.syntax.codeBlock.wrapperRender;
    if (typeof customWrapperRender === 'function') {
      return customWrapperRender(lang, code, html);
    }
    return html;
  }

  /**
   * 生成缩进代码块（没有行号、没有代码高亮）
   */
  $getIndentCodeBlock(str) {
    if (!this.indentedCodeBlock) {
      return str;
    }
    return this.$recoverCodeInIndent(str).replace(INDENTED_CODE_REG, (match, code) => {
      const lineCount = (match.match(/\n/g) || []).length;
      const sign = this.$engine.hash(match);
      const html = `<pre data-sign="${sign}" data-lines="${lineCount}"><code class="indent-code">${escapeHTMLSpecialChar(
        code.replace(/\n( {4}|\t)/g, '\n'),
      )}</code></pre>`;
      // return this.getCacheWithSpace(this.pushCache(html), match, true);
      return prependLineFeedForParagraph(match, this.pushCache(html, sign, lineCount, match));
    });
  }

  /**
   * 预处理缩进代码块，将缩进代码块里的高亮代码块和行内代码进行占位处理
   * 占位符不能出现连续 3 个 `~`，否则会被识别成波浪线围栏
   */
  $replaceCodeInIndent(str) {
    if (!this.indentedCodeBlock) {
      return str;
    }
    return str.replace(INDENTED_CODE_REG, (match) => {
      return match.replace(/`/g, 'Indent~Code');
    });
  }

  /**
   * 恢复预处理的内容
   */
  $recoverCodeInIndent(str) {
    if (!this.indentedCodeBlock) {
      return str;
    }
    return str.replace(INDENTED_CODE_REG, (match) => {
      return match.replace(/Indent~Code/g, '`');
    });
  }

  // 仅补全渲染副本。引用末行已有围栏片段时，沿用该行并将流式光标移回正文。
  $dealUnclosingCode(str, openFence = scanCodeFences(str, undefined, this.indentedCodeBlock)) {
    if (!openFence) {
      // 流式光标在上一行时，暂不显示缩进的波浪线围栏片段。代码块内部的 ~ 仍是正文。
      return str.replace(/(CHERRYFLOWSESSIONCURSOR)\n[ \t]+(?:~T){1,2}\n$/, '$1\n');
    }
    // 如果有未闭合的代码块，则进行自动闭合
    const { unit, count, blockQuote, indent, start, lang } = openFence;
    const closingFence = `${blockQuote}${indent}${unit.repeat(count)}`;
    // 判断自动闭合的代码块内容是否为空（去掉末尾的空行）
    const sourceLines = str.slice(start).split('\n');
    let last = sourceLines.length - 1;
    while (last > 0 && !sourceLines[last].trim()) last -= 1;

    const contentCount = last;
    if (blockQuote && this.needCleanFlowCursor && contentCount > 0) {
      const end = getQuotedFenceEnd(sourceLines[last], openFence, closingFence);
      if (end) {
        sourceLines[last - 1] += FLOW_CURSOR;
        sourceLines[last] = end;
        return str.slice(0, start) + sourceLines.join('\n');
      }
    }
    const isEmptyCode = contentCount === 0;
    // 如果自动闭合的是mermaid图，则再判断第二行以后的内容是否为空，如果为空，则删除代码块
    const isEmptyMermaid = /^\s*mermaid\s*$/.test(lang) && contentCount === 1;
    // 与原逻辑保持一致：代码块位于文档开头时不做删除
    if (start > 0 && (isEmptyCode || isEmptyMermaid)) {
      return str.slice(0, start);
    }
    const $str = str.replace(/\n+$/, '').replace(/\n(?:`{1,2}|(?:~T){1,2}|~{1,2})$/, '');
    return `${$str}\n${closingFence}\n`;
  }

  // 围栏已定位，复用原有段落缓存。引用前缀放回占位符前，交给后续 Blockquote 处理。
  $renderFence(match, leadingContent, leadingContentBlockQuote, lang, code, source) {
    let $code = code;
    // 引用前的空行由 Blockquote 计入，子围栏只记录自己的源码行数。
    const { sign, lines } = this.computeLines(match, leadingContentBlockQuote ? '' : leadingContent, source);
    // 恢复引用前缀后，> 所在行已由外层计数，缓存只补充折叠掉的后续行。
    const cacheLines = leadingContentBlockQuote ? lines - 1 : lines;
    const cacheFence = (html) => {
      const result = this.getCacheWithSpace(this.pushCache(html, sign, cacheLines, match), match);
      return leadingContentBlockQuote ? result.replace(/^\n*/, (space) => space + leadingContentBlockQuote) : result;
    };
    let cacheCode = this.cacheData[sign];
    if (cacheCode) return cacheFence(cacheCode);
    $code = $code.replace(/~D/g, '$');
    $code = $code.replace(/~T/g, '~');

    /** 处理缩进 - start: 当首行围栏前存在多个空格缩进时，代码内容要相应去除相同数量的空格 */
    const indentSpaces = leadingContent?.match(/[ ]/g)?.length ?? 0;
    if (indentSpaces > 0) {
      const regex = new RegExp(`(^|\\n)[ ]{1,${indentSpaces}}`, 'g');
      $code = $code.replace(regex, '$1');
    }
    /** 处理缩进 - end */

    if (leadingContentBlockQuote) {
      // 层间空白可以变化。最后一个 > 后的首个空白属于引用，剩余部分是围栏缩进。
      const depth = normalizeFenceQuote(leadingContentBlockQuote).length;
      const indent = leadingContentBlockQuote.slice(leadingContentBlockQuote.lastIndexOf('>') + 2);
      const quote = `(?:>[\\t ]*){${depth - 1}}>[\\t ]?`;
      const prefix = new RegExp(`(^|\\n)${quote}(?:${indent}| {0,${indent.length}})`, 'g');
      $code = $code.replace(prefix, '$1');
    }

    // 还原语言行里被转义的保留关键字（~D => $、~T => ~），并清理流式光标占位符（兼容两种写法）
    let $lang = lang
      .replace(/~D/g, '$')
      .replace(/~T/g, '~')
      .replace(/\s*CHERRY_?FLOW_?SESSION_?CURSOR/g, '')
      .trim()
      .toLowerCase();
    // 从语言行中解析尺寸和对齐信息（如 mermaid #300px #200px #center）
    const mermaidSizeInfo = this.parseMermaidSize($lang);
    $lang = mermaidSizeInfo.lang;
    const { sizeAttrs: mermaidSizeAttrs, alignClass: mermaidAlignClass } = mermaidSizeInfo;
    // 如果是公式关键字，则直接返回
    if (/^(math|katex|latex)$/i.test($lang) && !this.isInternalCustomLangCovered($lang)) {
      const prefix = match.match(/^\s*/g);
      // ~D为经编辑器中间转义后的$，code结尾包含结束围栏前的所有换行符，所以不需要补换行
      return `${prefix}~D~D\n${$code}~D~D`; // 提供公式语法供公式钩子解析
    }
    [$code, $lang] = this.appendMermaid($code, $lang);
    // 自定义语言渲染，可覆盖内置的自定义语言逻辑
    const $oldLang = $lang;
    $lang = this.formatLang($lang);
    if (this.isInternalCustomLangCovered($lang)) {
      const renderCustom = () =>
        this.parseCustomLanguage($lang, $code, {
          lines,
          sign,
          match,
          cacheLines,
          lang: $oldLang,
          mermaidSizeAttrs,
          mermaidAlignClass,
        });
      // echarts 需要每次触发渲染。
      cacheCode = /^echarts$/i.test($lang) ? renderCustom() : this.cacheAndGetData(sign, renderCustom, 2000, -300);
      if (cacheCode) return cacheFence(cacheCode);
      // 渲染出错则按正常code进行渲染
    }
    cacheCode = this.cacheAndGetData(sign, () => this.$codeReplace($code, $lang, sign, lines), 2000, -300);
    return cacheFence(cacheCode);
  }

  beforeMakeHtml(source, sentenceMakeFunc, markdownParams) {
    const selfClosing = this.selfClosing || this.$cherry.options.engine.global.flowSessionContext;
    let offset = 0;
    let $str = '';
    const renderFence = (open, bodyTo, end) => {
      const unclosed = end === undefined;
      if (unclosed && !selfClosing) return;
      // 只对渲染副本补全。offset 始终沿用真实源码的位置。
      const text = unclosed ? this.$dealUnclosingCode(source.slice(0, bodyTo), open).replace(/\n+$/, '') : source;
      let { start } = open;
      while (start > offset && source[start - 1] === '\n') start -= 1;
      $str += source.slice(offset, start);
      offset = end ?? bodyTo;
      if (text.length <= open.start) {
        $str += source.slice(start, open.start);
        return;
      }
      const leading = source.slice(
        start + (source[start] === '\n' ? 1 : 0),
        open.infoFrom - open.unit.length * open.count,
      );
      const codeEnd = unclosed ? text.lastIndexOf('\n') + 1 : bodyTo;
      // 与真实结束围栏一样，把分隔换行留给下一段，下一围栏才能识别前置空行。
      if (unclosed && open.depth && source[bodyTo - 1] === '\n') offset -= 1;
      const original = unclosed && open.depth ? source.slice(start, offset) : undefined;
      $str += this.$renderFence(
        text.slice(start, end),
        leading,
        open.blockQuote,
        text.slice(open.infoFrom, open.bodyFrom - 1),
        text.slice(open.bodyFrom, codeEnd),
        original,
      );
      if (unclosed && offset === bodyTo) $str += '\n';
    };
    const openAtEnd = scanCodeFences(source, renderFence, this.indentedCodeBlock);
    const tail = source.slice(offset);
    $str += selfClosing && !openAtEnd ? this.$dealUnclosingCode(tail, null) : tail;

    // 围栏已缓存，只保护剩余缩进代码中的行内反引号。
    if ($str.includes('`')) $str = this.$replaceCodeInIndent($str);

    // 表格里处理行内代码，让一个td里的行内代码语法生效，让跨td的行内代码语法失效
    $str = $str.replace(/** @type {RegExp} */ (getTableRule(true)), (whole, ...args) => {
      return whole
        .replace(/\\\|/g, '~CHERRYNormalLine')
        .split('|')
        .map((oneTd) => {
          return this.makeInlineCode(oneTd, false).replace(/~CHERRYNormalLine/g, '\\|');
        })
        .join('|')
        .replace(/`/g, '\\`');
    });
    // 为了避免InlineCode被HtmlBlock转义，需要在这里提前缓存
    // InlineBlock只需要在afterMakeHtml还原即可
    $str = this.makeInlineCode($str, true);

    // 处理缩进代码块
    $str = this.$getIndentCodeBlock($str);

    return $str;
  }

  /**
   * 格式化语言，如果配置了自定义语言“all”，则无脑替换成“all”
   * @param {string} lang 语言
   * @returns {string} 格式化后的语言
   */
  formatLang(lang) {
    // 增加一个潜规则，即便配置了all，也不处理mermaid
    if (this.customLang.indexOf('all') !== -1 && lang !== 'mermaid') {
      return 'all';
    }
    return lang;
  }

  makeInlineCode(str, needAutoClose = true) {
    let $str = str;
    if (this.INLINE_CODE_REGEX.test($str)) {
      $str = $str.replace(escapedBacktick, '~~not~inlineCode');
      $str = $str.replace(this.INLINE_CODE_REGEX, (match, syntax, code) => {
        if (code.trim() === '`') {
          return match;
        }
        let $code = code.replace(/~~not~inlineCode/g, '\\`');
        $code = $code.replace(/~CHERRYNormalLine/g, '|');
        // 行内语法里的换行不应该生效，需要替换成空格
        $code = $code.replace(/\n/g, ' ');
        $code = $code.replace(/\\/g, '\\\\');

        // 如果行内代码只有一个颜色值，则在code末尾追加一个颜色圆点
        const trimmed = $code.trim();
        const isHex = /^#([0-9a-fA-F]{6})$/i.test(trimmed);
        const isRgb = /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i.test(trimmed);
        const isHsl = /^hsl\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*\)$/i.test(trimmed);
        const escaped = escapeHTMLSpecialChar($code);
        let html = '';
        if (this.showInlineColor && (isHex || isRgb || isHsl)) {
          const color = trimmed;
          html = `<code>${escaped}<span class="ch-inline-color" style="background:${color};"></span></code>`;
        } else {
          html = `<code>${escaped}</code>`;
        }

        const sign = this.$engine.hash(html);
        CodeBlock.inlineCodeCache[sign] = html;
        const key = `~~CODE${sign}$`;
        this.$engine.imageSource?.recordPlaceholder(key, match);
        return key;
      });
      $str = $str.replace(/~~not~inlineCode/g, '\\`');
    }
    /**
     * 处理行内代码块自动补全
     * 注意：表格里的行内代码块暂【不支持】自动补全
     */
    if (needAutoClose) {
      if (
        this.$cherry.options.engine.syntax.inlineCode.selfClosing ||
        this.$cherry.options.engine.global.flowSessionContext
      ) {
        let hasAutoClose = false;
        $str = $str.replace(/(^|\n)([^\n]+)(\n$)/, (match, prefix, content, suffix) => {
          let $content = content.replace(escapedBacktick, '~~not~inlineCode').replace(/`+$/, '');
          hasAutoClose = /(`+)([^`]+)$/.test($content) && !/(`+)([^`]*~~CODE[^`]+)$/.test($content);
          if (!hasAutoClose) {
            $content = $content.replace(/~~not~inlineCode/g, '\\`');
            return `${prefix}${$content}${suffix}`;
          }
          $content = $content.replace(/(`+)([^`]+)$/, '$1$2$1').replace(/~~not~inlineCode/g, '\\`');
          return `${prefix}${$content}${suffix}`;
        });
        if (hasAutoClose) {
          $str = this.makeInlineCode($str, false);
        }
      }
    }
    return $str;
  }

  makeHtml(str) {
    return str;
  }

  rule() {
    return getCodeBlockRule();
  }
}

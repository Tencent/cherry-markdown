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
import { highlightCode } from '@/utils/prism';
import { escapeHTMLAttribute, escapeHTMLSpecialChar } from '@/utils/sanitize';
import {
  FENCE_INDENT,
  FENCE_QUOTE,
  getTableRule,
  getCodeBlockRule,
  getCodeBlockParts,
  getCodeBlockLanguage,
} from '@/utils/regexp';
import { getIndent, prependLineFeedForParagraph } from '@/utils/lineFeed';

const CUSTOM_WRAPPER = {
  figure: 'figure',
};

/**
 * 缩进代码块的匹配正则
 * 源字符串拆分如下
 *   begin  : (?:^|\n\s*\n)(?: {4}|\t)                          — 开头：行首或空行后，紧跟 4 个空格或 1 个 tab
 *   content: ([\s\S]+?)                                        — 代码主体（非贪婪）
 *   end    : (?=$|\n( {0,3}[^ \t\n]|\n[^ \t\n]))                — 结束：文末或遇到非缩进新段落
 */
const INDENTED_CODE_REG = /(?:^|\n\s*\n)(?: {4}|\t)([\s\S]+?)(?=$|\n( {0,3}[^ \t\n]|\n[^ \t\n]))/g;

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
    this.INLINE_CODE_REGEX = /(`+)(.+?(?:\n.+?)*?)\1/g;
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
    const $codeSrc = this.needCleanFlowCursor ? codeSrc.replace(/CHERRYFLOWSESSIONCURSOR/, '') : codeSrc;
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
          this.pushCache(containerHtml, props.sign, props.lines);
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
   * 预处理代码块
   * @param {string} match
   * @param {string} leadingContent
   * @param {string} code
   */
  computeLines(match, leadingContent, code) {
    const leadingSpaces = leadingContent;
    const lines = this.getLineCount(match, leadingSpaces);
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
      return prependLineFeedForParagraph(match, this.pushCache(html, sign, lineCount));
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

  /**
   * 匹配单行中的围栏：前置引用符号、空白、围栏字符、该行剩余内容
   * 注意：渲染链路里用户输入的裸 `~` 已被转义为 `~T`，所以波浪线围栏需要同时兼容 `~T` 与裸 `~`
   */
  static FENCE_LINE_REG = new RegExp(`^(${FENCE_QUOTE})(${FENCE_INDENT})(\`{3,}|~T(?:~T){2,}|~{3,})(.*)$`);

  // 相对容器的缩进。负值表示已退出容器，列表内的空行不结束列表项。
  static fenceIndent(line, quote, width) {
    if (!line.startsWith(quote)) return -1;
    const { end, column } = getIndent(line, quote.length);
    if (end === line.length) return 0;
    return column - (width || (quote && line[quote.length] === ' ' ? 1 : 0));
  }

  $dealUnclosingCode(str) {
    // 统计代码块围栏配对时，忽略 HTML 注释（<!-- ... -->）内部的围栏字符。
    // 否则注释里的代码围栏（如 <!-- ```plantuml ... ``` -->）会被误判为「奇数个 ```」，
    // 触发自动闭合后把注释后面的正文（如紧随其后的标题）吞进代码块。见 issue #885。
    const strForCount = str.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[`~]/g, ' '));
    const lines = str.split('\n');
    const masked = strForCount === str ? lines : strForCount.split('\n');
    let openFence = null;
    let changed = false;
    for (let index = 0; index < lines.length; index++) {
      const line = masked[index];
      const offset = openFence ? CodeBlock.fenceIndent(line, openFence.quote, openFence.width) : 0;
      if (offset < 0) {
        // 本行仍可能是另一个容器的开始围栏，交给下面的同一套规则解析。
        lines[index - 1] += `\n${openFence.closingFence}`;
        if (line) lines[index - 1] += line.startsWith(openFence.quote) ? `\n${openFence.quote}` : '\n';
        changed = true;
        openFence = null;
      }
      const matched = CodeBlock.FENCE_LINE_REG.exec(line);
      if (!matched) continue;
      const [, quote, prefix, fence, lang] = matched;
      if (openFence) {
        if (quote !== openFence.quote || prefix.trim() || !fence.startsWith(openFence.fence) || lang.trim()) continue;
        if (offset > 3) {
          // 缩进超过三列的围栏属于源码。沿用引擎的 ~ 转义，防止块正则再次把它当作结束符。
          lines[index] = lines[index].replace(fence, `~F${fence}`);
          changed = true;
        } else {
          openFence = null;
        }
        continue;
      }
      if (fence.startsWith('`') && lang.includes('`')) continue;
      const indent = prefix.replace(/\S/g, ' ');
      const width = prefix.trim() ? getIndent(indent).column : 0;
      if (!width && CodeBlock.fenceIndent(line, quote, width) > 3) continue;
      openFence = { quote, width, fence, lang, index, closingFence: quote + indent + fence };
    }
    if (changed) str = lines.join('\n');
    if (!openFence) return str;
    return this.$closeTrailingFence(str, lines, openFence);
  }

  $closeTrailingFence(str, lines, openFence) {
    const { closingFence, index: openIndex, lang } = openFence;
    let last = lines.length - 1;
    while (last > openIndex && !lines[last].trim()) last -= 1;
    const isEmptyCode = last === openIndex && this.$cherry.options.engine.global.flowSessionContext;
    // 如果自动闭合的是mermaid图，则再判断第二行以后的内容是否为空，如果为空，则删除代码块
    const isEmptyMermaid = /^\s*mermaid\s*$/.test(lang) && last === openIndex + 1;
    // 流式输入时暂不展示文末刚开始的空代码块。
    if (openIndex > 0 && (isEmptyCode || isEmptyMermaid)) {
      return `${lines.slice(0, openIndex).join('\n')}\n`;
    }
    const $str = str.replace(/\n+$/, '').replace(/\n(?:`{1,2}|(?:~T){1,2}|~{1,2})$/, '');
    return `${$str}\n${closingFence}\n`;
  }

  beforeMakeHtml(str, sentenceMakeFunc, markdownParams) {
    let $str = str;

    // 处理段落代码块自动闭合
    if (this.selfClosing || this.$cherry.options.engine.global.flowSessionContext) {
      $str = this.$dealUnclosingCode($str);
    }

    // 预处理缩进代码块
    $str = this.$replaceCodeInIndent($str);

    $str = $str.replace(this.RULE.reg, (...groups) => {
      const [match, leadingContent, quote] = groups;
      const { info: lang, code } = getCodeBlockParts(groups);
      // 列表标记留给 List，内容行只去掉对应宽度的缩进。
      const leading = leadingContent.replace(/^\n*/, '');
      const indent = leading.slice(quote.length);
      const prefix = indent.trim() ? leading : quote;
      const addBlockQuoteSignToResult = (result) =>
        prefix ? result.replace(/^\n*/, (lines) => lines + prefix) : result;
      let $code = code;
      const { sign, lines } = this.computeLines(match, leadingContent, code);
      // 从缓存中获取html
      let cacheCode = this.cacheData[sign];
      if (cacheCode && cacheCode !== '') {
        const result = this.getCacheWithSpace(this.pushCache(cacheCode, sign, lines), match);
        return addBlockQuoteSignToResult(result);
      }
      $code = this.$recoverCodeInIndent($code);
      $code = $code.replace(/~D/g, '$');
      $code = $code.replace(/~[TF]/g, (token) => (token === '~T' ? '~' : ''));

      if (quote || indent) {
        $code = $code.replace(new RegExp(`^${quote} {0,${indent.length}}`, 'gm'), '');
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
        // echarts渲染的场景不再缓存，因为缓存后无法触发echarts渲染
        if (!/^\s*echarts\s*$/.test($lang)) {
          cacheCode = this.cacheAndGetData(
            sign,
            () =>
              this.parseCustomLanguage($lang, $code, {
                lines,
                sign,
                match,
                addBlockQuoteSignToResult,
                lang: $oldLang,
                mermaidSizeAttrs,
                mermaidAlignClass,
              }),
            2000,
            -300,
          );
        } else {
          cacheCode = this.parseCustomLanguage($lang, $code, {
            lines,
            sign,
            match,
            addBlockQuoteSignToResult,
            lang: $oldLang,
            mermaidSizeAttrs,
            mermaidAlignClass,
          });
        }
        if (cacheCode && cacheCode !== '') {
          return this.getCacheWithSpace(this.pushCache(cacheCode, sign, lines), match);
        }
        // 渲染出错则按正常code进行渲染
      }
      cacheCode = this.cacheAndGetData(sign, () => this.$codeReplace($code, $lang, sign, lines), 2000, -300);
      const result = this.getCacheWithSpace(this.pushCache(cacheCode, sign, lines), match);
      return addBlockQuoteSignToResult(result);
    });
    // 表格里处理行内代码，让一个td里的行内代码语法生效，让跨td的行内代码语法失效
    $str = $str.replace(getTableRule(true), (whole, ...args) => {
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
      $str = $str.replace(/\\`/g, '~~not~inlineCode');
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
        return `~~CODE${sign}$`;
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
          let $content = content.replace(/\\`/g, '~~not~inlineCode').replace(/`+$/, '');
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

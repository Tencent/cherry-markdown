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
import HookCenter from './core/HookCenter';
import hooksConfig from './core/HooksConfig';
import NestedError, { $expectTarget, $expectInherit, $expectInstance } from './utils/error';
import { ImageSourceTracker, stripImageMarkers } from './utils/imageSource';
import { hashHex } from './utils/hash';
import SyntaxBase from './core/SyntaxBase';
import ParagraphBase from './core/ParagraphBase';
import { PUNCTUATION, longTextReg, imgBase64Reg, imgDrawioXmlReg, base64Reg, getCodeBlockRule } from './utils/regexp';
import { escapeHTMLSpecialChar, escapeHTMLAttribute } from './utils/sanitize';
import Logger from './Logger';
import AsyncRenderHandler from './utils/async-render-handler';
import UrlCache from './UrlCache';
import htmlParser from './utils/htmlparser';
import * as htmlparser2 from 'htmlparser2';
import LRUCache from './utils/LRUCache';
import { scanSvgTags } from './utils/svgTag';
import { initMathEngines } from './utils/math-loader';

export default class Engine {
  /**
   *
   * @param {Partial<import('./Cherry').CherryOptions>} markdownParams 初始化Cherry时传入的选项
   * @param {import('./Cherry').default} cherry Cherry实例
   */
  constructor(markdownParams, cherry) {
    this.$cherry = cherry;
    // Deprecated
    Object.defineProperty(this, '_cherry', {
      get() {
        Logger.warn('`_engine._cherry` is deprecated. Use `$engine.$cherry` instead.');
        return this.$cherry;
      },
    });
    this.initMath(markdownParams);
    this.$configInit(markdownParams);
    // 实例级确定性：内建段落 hook 每次从 ~~C0 开始编号，跨实例占位符一致
    ParagraphBase.resetCacheCounter();
    this.hookCenter = new HookCenter(hooksConfig, markdownParams, cherry);
    this.hooks = this.hookCenter.getHookList();
    this.asyncRenderHandler = new AsyncRenderHandler(cherry);
    // 使用LRU缓存替代普通对象
    this.hashCache = new LRUCache(20000); // 缓存最多20000个渲染结果
    this.hashStrMap = new LRUCache(2000); // 缓存最多2000个哈希值
    /** @type {Map<string, string> | undefined} */
    this.paragraphPlaceholders = undefined;
    this.cachedBigData = {};
    this.urlProcessorMap = {};
    // 0 表示行内缓存自清空后尚未处理 URL。段落可对比解析前后的版本，判断是否可能依赖 URL。
    this.urlDependencyVersion = 0;

    this.markdownParams = markdownParams;
    this.currentStrMd5 = [];
    this.globalConfig = markdownParams.engine.global;
    this.htmlWhiteListAppend = this.globalConfig.htmlWhiteList;
    this.htmlBlackList = this.globalConfig.htmlBlackList;
  }

  /**
   * 重新生成html
   * 这是为urlProcessor支持异步回调函数而实现的重新生成html的方法
   * 合并连续回调，等待 1s 后刷新行内缓存及可能依赖 URL 的段落缓存。
   */
  reMakeHtml() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.timer = setTimeout(() => {
      this.$clearRenderCache('url');
      const markdownText =
        this.$cherry.editor?.editor?.view?.state?.doc?.toString() ?? this.$cherry.getMarkdown?.() ?? '';
      const html = this.makeHtml(markdownText);
      this.$cherry.previewer?.refresh(html);
      this.$cherry.$event.emit('afterChange', {
        markdownText,
        html,
      });
    }, 1000);
  }

  urlProcessor(url, srcType) {
    this.urlDependencyVersion++;
    const key = `${srcType}_${url}`;
    if (this.urlProcessorMap[key]) {
      return this.urlProcessorMap[key];
    }
    let originUrl = this.$decodeReservedKeywords(url);
    originUrl = originUrl.replace(/&amp;/g, '&');
    const ret = this.$cherry.options.callback.urlProcessor(originUrl, srcType, (/** @type {string} */ newUrl) => {
      if (newUrl) {
        if (!this.urlProcessorMap[key]) {
          this.urlProcessorMap[key] = newUrl;
          this.reMakeHtml();
        }
      } else {
        delete this.urlProcessorMap[key];
      }
      return;
    });
    if (ret && ret !== originUrl) {
      return ret;
    }
    return url;
  }

  initMath(opts) {
    initMathEngines(this, opts);
  }

  $configInit(params) {
    if (params.hooksConfig && $expectTarget(params.hooksConfig.hooksList, Array)) {
      for (let key = 0; key < params.hooksConfig.hooksList.length; key++) {
        const hook = params.hooksConfig.hooksList[key];
        try {
          if (hook.getType() === 'sentence') {
            $expectInherit(hook, SyntaxBase);
          }

          if (hook.getType() === 'paragraph') {
            $expectInherit(hook, ParagraphBase);
          }
          $expectInstance(hook);
          hooksConfig.push(hook);
        } catch {
          throw new Error('the hook does not correctly inherit');
        }
      }
    }
  }

  $prepareMakeHtml(md) {
    this.asyncRenderHandler.clear();
    this.asyncRenderHandler.handleSyncRenderStart(md);
  }

  $completeMakeHtml(md) {
    this.asyncRenderHandler.handleSyncRenderCompleted(md);
  }

  $beforeMakeHtml(str) {
    let $str = str.replace(/\r\n/g, '\n'); // DOS to Unix
    $str = $str.replace(/\r/g, '\n'); // Mac to Unix
    // 避免正则性能问题，如/.+\n/.test(' '.repeat(99999)), 回溯次数过多
    // 参考文章：http://www.alloyteam.com/2019/07/13574/
    if ($str[$str.length - 1] !== '\n') {
      $str += '\n';
    }
    try {
      $str = this.$fireHookAction($str, 'sentence', 'beforeMakeHtml');
      return this.$fireHookAction($str, 'paragraph', 'beforeMakeHtml', this.$dealSentenceByCache.bind(this));
    } finally {
      this.svgFrame = undefined;
    }
  }

  dealAfterMakeHtml(str) {
    let $str = str.replace(/\\<\//g, '\\ </');
    $str = $str
      .replace(new RegExp(`\\\\(${PUNCTUATION})`, 'g'), (match, escapeChar) => {
        if (escapeChar === '&') {
          // & 字符需要特殊处理
          return match;
        }
        return escapeHTMLSpecialChar(escapeChar);
      })
      .replace(/\\&(?!(amp|lt|gt|quot|apos);)/g, () => '&amp;');
    $str = $str.replace(/\\ <\//g, '\\</');
    $str = $str.replace(/id="safe_(?=.*?")/g, 'id="'); // transform header id to avoid being sanitized
    return $str;
  }

  // 替换预留关键字
  $encodeReservedKeywords(str) {
    return str.replace(/[~$]/g, (ch) => (ch === '~' ? '~T' : '~D'));
  }

  // 还原预留关键字
  $decodeReservedKeywords(str) {
    return str.replace(/~D/g, '$').replace(/~T/g, '~');
  }

  $afterMakeHtml(str) {
    let $str = this.$fireHookAction(str, 'paragraph', 'afterMakeHtml', this.$dealSentenceByCache.bind(this));
    // str = this.fireHookAction(str, 'sentence', 'afterMakeHtml');
    $str = this.dealAfterMakeHtml($str);
    $str = UrlCache.restoreAll($str);
    $str = this.$decodeReservedKeywords($str);
    return $str;
  }

  $dealSentenceByCache(md) {
    return this.$checkCache(md, (str) => this.$dealSentence(str));
  }

  $dealSentence(md) {
    return this.$fireHookAction(md, 'sentence', 'makeHtml', this.$dealSentenceByCache.bind(this));
  }

  $fireHookAction(md, type, action, actionArgs) {
    let $md = md;
    const before = actionArgs?.before || '';
    const method = action === 'afterMakeHtml' ? 'reduceRight' : 'reduce';
    if (!this.hooks || !this.hooks[type] || !this.hooks[type][method]) {
      return $md;
    }
    try {
      let canContinue = true;
      $md = this.hooks[type][method]((newMd, oneHook) => {
        if (!canContinue) {
          return newMd;
        }
        if (!oneHook.$engine) {
          oneHook.$engine = this;
          // Deprecated
          Object.defineProperty(oneHook, '_engine', {
            get() {
              Logger.warn('`this._engine` is deprecated. Use `this.$engine` instead.');
              return this.$engine;
            },
          });
        }

        if (!oneHook[action]) {
          return newMd;
        }
        // 特殊处理：引用语法在实现嵌套引用时，需要将引用语法之前的语法进行执行，但不需要执行引用语法之后的语法
        if (before && type === 'paragraph' && action === 'afterMakeHtml') {
          if (oneHook.getName() === before) {
            canContinue = false;
          }
        }
        // const time = Date.now();
        const ret = oneHook[action](newMd, actionArgs, this.markdownParams);
        // const cost = Date.now() - time;
        // if (cost > 50) {
        //   console.log(`hook ${oneHook.getName()} ${action} cost ${Date.now() - time}ms`);
        // }
        return ret;
      }, $md);
    } catch (e) {
      throw new NestedError(e);
    }
    return $md;
  }

  /**
   * @deprecated 已废弃，推荐使用 .hash()
   */
  md5(str) {
    return this.hash(str);
  }

  /**
   * @deprecated 历史 API：原本基于 CryptoJS.SHA256 输出 64 位 hex。现已替换为
   * 轻量非加密 hash（xxHash32 双通道，输出 16 位 hex），仅用于缓存键、
   * 内部链接占位等场景。如有真实加密签名需求，请勿使用此方法。
   */
  sha256(str) {
    return hashHex(str);
  }

  hashHex(str) {
    return hashHex(str);
  }

  /**
   * 计算哈希值（非加密，用于缓存键）
   * @param {String} str 被计算的字符串
   * @returns {String} 哈希值（16 位小写 hex）
   */
  hash(str) {
    const cached = this.hashStrMap.get(str);
    if (cached !== undefined) {
      return cached;
    }
    const sign = hashHex(str);
    this.hashStrMap.set(str, sign);
    return sign;
  }

  $checkCache(str, func) {
    const sign = this.hash(str);
    const cached = this.hashCache.get(sign);
    if (cached !== undefined) {
      // 缓存只存 HTML，无法区分哪条结果使用了 URL。已有 URL 时，命中也按可能依赖处理。
      if (this.urlDependencyVersion > 0) this.urlDependencyVersion++;
      return { sign, html: cached };
    }
    const html = func(str);
    this.hashCache.set(sign, html);
    if (BUILD_ENV !== 'production') {
      Logger.log('markdown引擎渲染了：', str);
    }
    return { sign, html };
  }

  $dealParagraph(md) {
    return this.$fireHookAction(md, 'paragraph', 'makeHtml', this.$dealSentenceByCache.bind(this));
  }

  // 缓存大文本数据，用以提升渲染性能
  $cacheBigData(md) {
    // 暂存所有代码块
    const codeBlocks = [];
    let $md = md.replace(getCodeBlockRule().reg, (whole, m1, m2) => {
      const cacheKey = `codeBlockBegin${codeBlocks.length}codeBlockEnd`;
      codeBlocks.push(whole);
      return cacheKey;
    });

    $md = $md.replace(base64Reg, (dataUri) => {
      // 关键：cacheKey 以 `~` 包裹。由于 $encodeReservedKeywords 已在本方法之前执行，
      // 用户输入的所有裸 `~` 均已被替换为 `~T`，因此攻击者无法在触发文档中构造出
      // 带裸 `~` 前后缀的占位符来命中 cachedBigData，彻底阻断跨文档缓存回显。
      const cacheKey = `~bigDataBegin${this.hash(dataUri)}bigDataEnd~`;
      // 还原点位于属性值上下文（img/audio/video 的 src），必须按属性上下文转义，
      // 否则 blob 内部的 " 可闭合 src 属性并注入事件处理器，绕过 DOMPurify
      this.cachedBigData[cacheKey] = escapeHTMLAttribute(dataUri);
      return cacheKey;
    });
    $md = $md.replace(imgBase64Reg, (whole, m1, m2) => {
      const cacheKey = `~bigDataBegin${this.hash(m2)}bigDataEnd~`;
      // 还原点位于 <img src="..."> 的属性值上下文，必须按属性上下文转义，
      // 否则 blob 内部的 " 可闭合 src 属性并注入事件处理器，绕过 DOMPurify
      this.cachedBigData[cacheKey] = escapeHTMLAttribute(m2);
      return `${m1}${cacheKey})`;
    });
    $md = $md.replace(imgDrawioXmlReg, (whole, m1, m2) => {
      const cacheKey = `~bigDataBegin${this.hash(m2)}bigDataEnd~`;
      // data-xml 会被还原到属性值上下文中，缓存时先按属性上下文转义，
      // 避免 DOMPurify 之后还原的内容闭合属性并注入事件属性
      this.cachedBigData[cacheKey] = escapeHTMLSpecialChar(m2);
      return `${m1}${cacheKey}}`;
    });

    // 长属性可能与后续图元、结束标签连在一起，不能等到清洗之后才恢复。
    // 只有命中超长文本时才扫描 SVG，按原文偏移推进，保留普通长文本的转义路径。
    let svgTags;
    let tagIndex = 0;
    let depth = 0;
    let lineStart = 0;
    const cacheLongText = (whole, offset) => {
      if (this.$cherry.options.engine.syntax.svg) {
        svgTags ??= scanSvgTags($md);
        while (tagIndex < svgTags.length && svgTags[tagIndex].index <= lineStart + offset) {
          const tag = svgTags[tagIndex];
          if (tag.type === 'begin') depth += 1;
          else if (tag.type === 'end' && tag.end >= 0) depth = Math.max(0, depth - 1);
          tagIndex += 1;
        }
        if (depth) return whole;
      }
      const cacheKey = `~bigDataBegin${this.hash(whole)}bigDataEnd~`;
      // 长文本可能被还原到文本节点或属性值上下文，完整转义 < > & " ' 以同时覆盖两种场景，
      // 避免 DOMPurify 之后写回的内容被浏览器解析为新标签或闭合属性
      this.cachedBigData[cacheKey] = escapeHTMLSpecialChar(whole);
      return cacheKey;
    };
    const tmpArr = $md.split(/\n/);
    for (let i = 0; i < tmpArr.length; i++) {
      const lineLength = tmpArr[i].length;
      if (lineLength > 6000) {
        tmpArr[i] = tmpArr[i].replace(longTextReg, cacheLongText);
      }
      lineStart += lineLength + 1;
    }
    $md = tmpArr.join('\n');
    // 恢复所有代码块
    $md = $md.replace(/codeBlockBegin(\d+)codeBlockEnd/g, (whole, index) => codeBlocks[index] ?? '');
    return $md;
  }

  /**
   * 还原缓存的大文本。
   * 注意：本方法在 DOMPurify（HtmlBlock.afterMakeHtml）之后执行，与 CodeBlock.restoreCache、
   * UrlCache.restoreAll、LinkFormatter.afterMakeHtml 同属「净化后写回点」。
   * 写入这里的内容必须先按上下文转义，否则会绕过净化直接进入最终 HTML。
   * @param {string} md
   */
  $deCacheBigData(md) {
    // 严格匹配 `~bigDataBegin...bigDataEnd~`：前后缀必须为裸 `~`。
    // 由于用户原文中的 `~` 在 $encodeReservedKeywords 阶段已被替换为 `~T`，
    // 因此只有 $cacheBigData 自身写入的占位符才能命中该正则，
    // 彻底阻断攻击者用纯文本 token 触发回显他人缓存内容。
    // 中间字符集排除 `~`，防止贪婪跨越多个相邻占位符。
    return md.replace(/~bigDataBegin[^\n~]+?bigDataEnd~/g, (whole) => {
      // 未命中缓存时（如用户原文中恰好包含该形态的文本）保留原文，避免被替换成 "undefined"
      return this.cachedBigData[whole] ?? whole;
    });
  }

  /**
   * 是否正在流式输入 <svg> 标签的内容（存在尚未闭合的 <svg 起始标签），支持嵌套 svg
   * @param {string} md 内容
   * @returns {boolean}
   */
  $isUnclosedSvgTag(md) {
    const frame = { unclosed: false };
    const tags = scanSvgTags(md, true, frame);
    if (tags.length) this.svgFrame = { ...frame, tags, source: md };
    return frame.unclosed;
  }

  /**
   * 流式输出场景时，在最后增加一个光标占位
   * @param {string} md 内容
   * @returns {string}
   */
  $setFlowSessionCursorCache(md, forceNoCursor = false) {
    if (forceNoCursor) {
      return md;
    }
    if (this.$cherry.options.engine.global.flowSessionContext && this.$cherry.options.engine.global.flowSessionCursor) {
      // 针对波浪线代码块围栏做特殊处理：必须先于加粗/斜体/删除线的判断，
      // 否则结尾的 ~~~ 会被当成强调语法，光标占位符会插到围栏所在行内，导致围栏无法被识别
      if (/\n[^\S\n]*~{1,}[^\S\n]*\n*$/.test(md)) {
        return md.replace(/(\n[^\S\n]*~{1,}[^\S\n]*\n*)$/, 'CHERRYFLOWSESSIONCURSOR$1');
      }
      // 流式输入 <svg> 标签时，不追加光标占位
      if (this.$cherry.options.engine.syntax.svg && this.$isUnclosedSvgTag(md)) {
        return md;
      }
      // 为了不破坏加粗、斜体等语法，光标占位符放在加粗、斜体语法后面
      if (/[*_~^]+\n*$/.test(md)) {
        return md.replace(/([*_~^]+\n*)$/, 'CHERRYFLOWSESSIONCURSOR$1');
      }
      // 针对信息面板和手风琴做特殊处理
      if (/:::\s*\n*$/.test(md) || /\+\+[+-]*\s*\n*$/.test(md)) {
        return md;
      }
      // 针对代码块做特殊处理
      if (/\n\s*`{1,}\s*\n*$/.test(md)) {
        return md.replace(/(\n\s*`{1,}\s*\n*)$/, 'CHERRYFLOWSESSIONCURSOR$1');
      }
      // 针对无序列表做特殊处理
      if (/\n\s*[-*]$/.test(md)) {
        // 下一列表项刚输入 - 时，光标不能回退到上一行的结束围栏内
        if (/(?:^|\n)(?:[ \t]*|(?:>[ \t]*)+)(?:`{3,}|~{3,})[ \t]*\n[ \t]*-$/.test(md)) {
          return md.replace(/-$/, 'CHERRYFLOWSESSIONCURSOR-');
        }
        return md.replace(/(\n\s*[-*])$/, 'CHERRYFLOWSESSIONCURSOR$1');
      }
      // 针对表格做特殊处理
      // 针对表格的第二行做特殊处理
      if (/\|[\s-:]+\|*\n*$/.test(md)) {
        return md;
      }
      if (/\|\n*$/.test(md)) {
        return md.replace(/(\|\n*)$/, 'CHERRYFLOWSESSIONCURSOR$1');
      }
      // 针对换行符做特殊处理
      if (/\n+$/.test(md)) {
        return md.replace(/(\n+)$/, 'CHERRYFLOWSESSIONCURSOR$1');
      }
      const result = `${md}CHERRYFLOWSESSIONCURSOR`;
      // 只有末尾追加光标不改变标签偏移，行内插入仍交给 SVG Hook 重新扫描。
      if (this.svgFrame?.source === md) this.svgFrame.source = result;
      return result;
    }
    return md;
  }

  /**
   * 流式输出场景时，把最后的光标占位替换为配置的dom元素，并在一段时间后删除该元素
   * @param {string} md 内容
   * @param {boolean} forceNoCursor 是否强制不添加光标占位
   * @returns {string}
   */
  $clearFlowSessionCursorCache(md, forceNoCursor = false) {
    if (this.$cherry.options.engine.global.flowSessionCursor) {
      if (this.clearCursorTimer) {
        clearTimeout(this.clearCursorTimer);
      }
      if (!forceNoCursor && typeof this.$cherry.clearFlowSessionCursor === 'function') {
        this.clearCursorTimer = setTimeout(() => {
          this.$cherry.clearFlowSessionCursor();
        }, 2560);
      }
      return md.replace(/CHERRYFLOWSESSIONCURSOR/g, this.$cherry.options.engine.global.flowSessionCursor);
    }
    return md;
  }

  /**
   * @param {string} md md字符串
   * @param {'string'|'object'} returnType 返回格式，string：返回html字符串，object：返回结构化数据
   * @param {boolean} forceNoCursor 是否强制不添加光标占位
   * @returns {string|object} 获取html
   */
  makeHtml(md, returnType = 'string', forceNoCursor = false) {
    this.$prepareMakeHtml(md);
    // 一次渲染用到的占位符必须全部保留，不能随跨文档复用的 LRU 缓存一起淘汰。
    const previous = this.paragraphPlaceholders;
    const previousSource = this.sourceTracker;
    this.paragraphPlaceholders = new Map();
    this.sourceTracker =
      this.$cherry.editor && md.includes('![') ? new ImageSourceTracker(md, this.$encodeReservedKeywords) : null;
    try {
      return this.$renderDocument(md, returnType, forceNoCursor);
    } finally {
      this.paragraphPlaceholders = previous;
      this.sourceTracker = previousSource;
    }
  }

  /** @private */
  $renderDocument(md, returnType, forceNoCursor) {
    this.cachedBigData = {};
    let $md = this.$setFlowSessionCursorCache(md, forceNoCursor);
    // 必须在 $cacheBigData 之前执行 $encodeReservedKeywords：
    // 1. 用户文档中的裸 `~` 会被转义为 `~T`，使攻击者无法伪造带裸 `~` 的占位符；
    // 2. $cacheBigData 自身写入的 cacheKey 中的 `~` 则是在 encode 之后，不会被转义。
    $md = this.$encodeReservedKeywords($md);
    $md = this.$cacheBigData($md);
    $md = this.$beforeMakeHtml($md);
    const tracker = this.sourceTracker;
    this.sourceTracker = null;
    const source = tracker?.finish($md);
    $md = this.$dealParagraph($md);
    $md = this.$afterMakeHtml($md);
    this.$fireHookAction($md, 'paragraph', '$cleanCache');
    $md = this.$deCacheBigData($md);
    $md = this.$clearFlowSessionCursorCache($md, forceNoCursor);
    // 只有对应预览接收本次结果时才使用内部标记，独立渲染与公共回调始终返回干净的 HTML。
    const marked = $md;
    if (tracker) $md = stripImageMarkers(marked);
    this.previewImages = source ? { html: $md, marked, source } : null;
    this.$completeMakeHtml($md);
    if (returnType === 'object') {
      return htmlparser2.parseDocument($md.replace(/\n/g, ''));
    }
    return $md;
  }

  // 只交付与当次预览匹配的结果，避免独立调用 makeHtml 覆盖正在展示的来源。
  $takePreviewImages(html) {
    if (!this.previewImages || this.previewImages.html !== html) return;
    const pending = this.previewImages;
    this.previewImages = null;
    return pending;
  }

  makeHtmlForMe(md, name) {
    let $md = md;
    $md = this.$dealParagraph($md);
    $md = this.$fireHookAction($md, 'paragraph', 'afterMakeHtml', { before: name });
    return $md;
  }

  makeHtmlForBlockquote(md) {
    return this.makeHtmlForMe(md, 'blockquote');
  }

  makeHtmlForFootnote(md) {
    return this.makeHtmlForMe(md, 'footnote');
  }

  mounted() {
    this.$fireHookAction('', 'sentence', 'mounted');
    this.$fireHookAction('', 'paragraph', 'mounted');
    // UrlCache.clear();
  }

  /**
   * @param {string} html html字符串
   * @param {'simple' | 'preview'} [mode] 预览编辑时还原 Cherry 渲染的行内格式
   * @returns {string} 获取markdown
   */
  makeMarkdown(html, mode = 'simple') {
    return htmlParser.run(html, mode);
  }

  /**
   * 清理engine的缓存
   */
  clearCache() {
    this.$clearRenderCache('paragraph');
  }

  // 显式清理只作用于段落。URL 更新还需要重新执行行内语法。
  $clearRenderCache(reason) {
    if (reason === 'url') {
      this.hashCache.clear();
      this.urlDependencyVersion = 0;
    }
    this.hooks.paragraph?.forEach((hook) => {
      if (reason === 'url' && 'urlIndependent' in hook && hook.urlIndependent === true) return;
      // @ts-ignore
      hook.clearCache && hook.clearCache();
    });
  }
}

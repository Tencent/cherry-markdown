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
// @ts-nocheck
import { rgbToHex } from './color';

/** @typedef {'simple' | 'preview'} ConversionMode */

/**
 * 将html内容转换成md内容的工具
 * 调用方式为：htmlParser.run(htmlStr)
 * 主要流程为：
 *    1、接收html字符串
 *    2、根据html字符串生成html语法树
 *    3、递归遍历语法树，将标签替换为对应的markdown语法
 **/
const htmlParser = {
  /**
   * 入口函数，负责将传入的html字符串转成对应的markdown源码
   * @param {string} htmlStr
   * @param {ConversionMode} [mode] 粘贴时精简样式，预览编辑时保留原有格式
   * @returns {string} 对应的markdown源码
   */
  run(htmlStr, mode = 'simple') {
    let $htmlStr = `<div>${htmlStr}</div>`;
    // 挂载对应的格式化引擎，这里挂载的是markdown逆向引擎，后续可以扩展支持其他标记语言
    this.tagParser.formatEngine = this.mdFormatEngine;
    // 去掉注释
    $htmlStr = $htmlStr.replace(/<!--[\s\S]*?-->/g, '');
    // 将html字符串解析成html语法树
    let htmlparsedArrays = this.htmlParser.parseHtml($htmlStr);
    // 整个列表项也可能只包含一段有颜色的文字。
    if (mode !== 'preview') {
      htmlparsedArrays = this.paragraphStyleClear(htmlparsedArrays);
    }
    // 核心逻辑，遍历html语法树，生成对应的markdown源码
    return this.$dealHtml(htmlparsedArrays, mode)
      .replace(/\n{3,}/g, '\n\n\n')
      .replace(/&gt;/g, '>')
      .replace(/&lt;/g, '<')
      .replace(/&amp;/g, '&')
      .trim('\n');
  },
  /**
   * 解析html语法树
   * @param {Array} arr
   * @param {ConversionMode} mode
   * @returns {string} 对应的markdown源码
   */
  $dealHtml(arr, mode) {
    let ret = '';
    for (let i = 0; i < arr.length; i++) {
      const temObj = arr[i];
      // 链接文字本身是网址时，浏览器会把嵌套的自动链接拆成两个相邻的 a。
      if (mode === 'preview' && temObj.name === 'a' && temObj.attrs.href && !temObj.children.length) {
        const next = arr[i + 1];
        if (next?.name === 'a' && next.attrs.title === temObj.attrs.href && next.attrs.href === temObj.attrs.href) {
          temObj.children = next.children;
          i += 1;
        }
      }
      if (temObj.type === 'tag') ret = this.$handleTagObject(temObj, ret, mode);
      else if (temObj.type === 'text' && temObj.content.length > 0) {
        ret += temObj.content
          .replace(/&nbsp;/g, ' ')
          .replace(/[\n]+/g, '\n')
          .replace(/^[ \t\n]+\n\s*$/, '\n');
      }
    }
    return ret;
  },
  /**
   * 处理html标签内容
   * @param {object} temObj
   * @param {string} returnString
   * @param {ConversionMode} mode
   */
  $handleTagObject(temObj, returnString, mode) {
    let ret = returnString;
    if (temObj.attrs.class && /(ch-icon-square|ch-icon-check)/.test(temObj.attrs.class)) {
      // 针对checklist
      if (temObj.attrs.class.indexOf('ch-icon-check') >= 0) {
        ret += '[x]';
      } else {
        ret += '[ ]';
      }
    } else if (temObj.attrs.class && /cherry-code-preview-lang-select/.test(temObj.attrs.class)) {
      // 如果是代码块的选择语言标签，则不做任何处理
      ret += '';
    } else {
      // 列表前有内容时需要换行，否则嵌套列表会和父级文字连在同一行
      if (/^[ou]l$/.test(temObj.name) && !/(^|\n)[ \t]*$/.test(ret)) {
        ret += '\n';
      }
      // 如果是标签
      const tagText = this.$dealTag(temObj, mode);
      if (/^(?:pre|code)$/.test(temObj.name) && /^`{3,}\n/.test(tagText)) {
        // 代码块的围栏必须独占一行，否则后面的内容都会变成代码
        ret += `${ret && !ret.endsWith('\n') ? '\n' : ''}${tagText}\n`;
      } else {
        ret += tagText;
      }
    }
    return ret;
  },
  /**
   * 解析具体的html标签
   * @param {HTMLElement} obj
   * @param {ConversionMode} mode
   * @returns {string} 对应的markdown源码
   */
  $dealTag(obj, mode) {
    const self = this;
    let tmpText = '';
    if (obj.children) {
      // 递归每一个子元素
      tmpText = self.$dealHtml(obj.children, mode);
    }
    if (/(style|meta|link|script)/.test(obj.name)) {
      return '';
    }
    if (obj.name === 'code' || obj.name === 'pre') {
      // 解析代码块 或 行内代码
      // pre时，强制转成代码块
      return self.tagParser.codeParser(obj, self.$dealCodeTag(obj), obj.name === 'pre');
    }
    if (typeof self.tagParser[`${obj.name}Parser`] === 'function') {
      // 解析对应的具体标签
      return self.tagParser[`${obj.name}Parser`](obj, tmpText, mode);
    }
    return tmpText;
  },
  /**
   * 解析代码块
   * 本函数认为代码块是由text标签和li标签组成的
   * @param {HTMLElement} obj
   * @returns {string} 对应的markdown源码
   */
  $dealCodeTag(obj) {
    const self = this;
    if (obj.children.length < 0) {
      return '';
    }
    let ret = '';
    for (let i = 0; i < obj.children.length; i++) {
      const temObj = obj.children[i];
      if (temObj.type !== 'text') {
        // 如果是非text标签，则需要处理换行逻辑
        if (temObj.name === 'li') {
          ret += '\n';
        }
        if (temObj.name === 'br') {
          ret += '\n';
        }
        // 递归找到对应的代码文本
        ret += self.$dealCodeTag(temObj);
      } else {
        ret += temObj.content.replace(/&nbsp;/g, ' ');
      }
    }
    return ret;
  },

  /** **
   * html解析器
   * 将html解析成对象数组
   * https://github.com/HenrikJoreteg/html-parse-stringify
   **/
  htmlParser: {
    attrRE: /([^\s="'<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g,
    lookup: {
      area: true,
      base: true,
      br: true,
      col: true,
      embed: true,
      hr: true,
      img: true,
      video: true,
      input: true,
      keygen: true,
      link: true,
      menuitem: true,
      meta: true,
      param: true,
      source: true,
      track: true,
      wbr: true,
    },
    tagRE: /<(?:"[^"]*"['"]*|'[^']*'['"]*|[^'">])+>/g,
    empty: Object.create ? Object.create(null) : {},
    parseTags(tag) {
      const res = {
        type: 'tag',
        name: '',
        voidElement: false,
        attrs: {},
        children: [],
      };

      const tagMatch = tag.match(/^<\s*([^\s/>]+)/);
      if (!tagMatch) {
        return res;
      }

      const tagName = tagMatch[1];
      if (Object.prototype.hasOwnProperty.call(this.lookup, tagName) || tag.charAt(tag.length - 2) === '/') {
        res.voidElement = true;
      }
      res.name = tagName;

      let endIndex = tag.length;
      if (tag.endsWith('/>')) {
        endIndex = -2;
      } else if (tag.endsWith('>')) {
        endIndex = -1;
      }

      const rawAttrs = tag.slice(tagMatch[0].length, endIndex);
      rawAttrs.replace(this.attrRE, (_, name, doubleQuoted, singleQuoted, unquoted) => {
        res.attrs[name] = doubleQuoted ?? singleQuoted ?? unquoted ?? '';
      });

      return res;
    },
    parseHtml(html, options) {
      const self = this;
      const $options = options || {};
      $options.components || ($options.components = this.empty);
      const result = [];
      let current;
      let level = -1;
      const arr = [];
      const byTag = {};
      let inComponent = false;

      html.replace(this.tagRE, (tag, index) => {
        if (inComponent) {
          if (tag !== `</${current.name}>`) {
            return;
          }
          inComponent = false;
        }
        const isOpen = tag.charAt(1) !== '/';
        const start = index + tag.length;
        const nextChar = html.charAt(start);
        let parent;

        if (isOpen) {
          level += 1;

          current = self.parseTags(tag);
          if (current.type === 'tag' && $options.components[current.name]) {
            current.type = 'component';
            inComponent = true;
          }

          if (!current.voidElement && !inComponent && nextChar && nextChar !== '<') {
            current.children.push({
              type: 'text',
              content: html.slice(start, html.indexOf('<', start)),
            });
          }

          byTag[current.tagName] = current;

          // if we're at root, push new base node
          if (level === 0) {
            result.push(current);
          }

          parent = arr[level - 1];

          if (parent) {
            parent.children.push(current);
          }

          arr[level] = current;
        }

        if (!isOpen || current.voidElement) {
          level -= 1;
          if (!inComponent && nextChar !== '<' && nextChar) {
            // trailing text node
            if (arr[level]) {
              arr[level].children.push({
                type: 'text',
                content: html.slice(start, html.indexOf('<', start)),
              });
            }
          }
        }
      });
      return result;
    },
  },

  /** **
   * 标签解析器
   * 解析对应的标签，并调用格式化引擎生成对应格式内容
   **/
  tagParser: {
    // 挂载的解析引擎，一次只能挂在一个解析引擎，目前只实现和挂载了markdown解析引擎
    formatEngine: {},
    /**
     * 解析p标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    pParser(obj, str) {
      const $str = str;
      if (/\n$/.test($str)) {
        return $str;
      }
      return `${$str}\n`;
    },
    /**
     * 解析div标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    divParser(obj, str) {
      const $str = str;
      if (/\n$/.test($str)) {
        return $str;
      }
      return `${$str}\n`;
    },
    /**
     * 解析span标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @param {ConversionMode} mode
     * @returns {string} str
     */
    spanParser(obj, str, mode) {
      let text = str.replace(/\t/g, '').replace(/\n/g, ' ');
      if (mode !== 'preview' || !obj.attrs?.style || !text.trim()) {
        return text;
      }
      const style = `${obj.attrs.style};`;
      const color = this.styleParser.colorAttrParser(style);
      const size = this.styleParser.sizeAttrParser(style);
      const background = this.styleParser.bgColorAttrParser(style);
      if (color) text = this.formatEngine.convertColor(text, color);
      if (size) text = this.formatEngine.convertSize(text, size);
      if (background) text = this.formatEngine.convertBgColor(text, background);
      if (/(?:^|;)\s*text-decoration(?:-line)?:\s*underline\s*;/i.test(style)) {
        // 行内下划线两侧的空格已包含在相邻文本里。
        text = this.formatEngine.convertU(text).trim();
      }
      return text;
    },
    emParser(obj, str, mode) {
      return mode === 'preview' ? this.iParser(obj, str) : str;
    },
    markParser(obj, str, mode) {
      return mode === 'preview' && str.trim() ? `==${str}==` : str;
    },
    /**
     * 解析code标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @param {boolean} isBlock 是否强制为代码块
     * @returns {string} str
     */
    codeParser(obj, str, isBlock = false) {
      return this.formatEngine.convertCode(str, isBlock);
    },
    /**
     * 解析br标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    brParser(obj, str) {
      return this.formatEngine.convertBr(str, '\n');
    },
    /**
     * 解析img标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    imgParser(obj, str) {
      if (obj.attrs && obj.attrs['data-control'] === 'tapd-graph') {
        return this.formatEngine.convertGraph(obj.attrs.title, obj.attrs.src, obj.attrs['data-origin-xml'], obj);
      }
      if (obj.attrs && obj.attrs.src) {
        return this.formatEngine.convertImg(obj.attrs.alt, obj.attrs.src);
      }
      return '';
    },
    /**
     * 解析video标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    videoParser(obj, str) {
      if (obj.attrs && obj.attrs.src) {
        return this.formatEngine.convertVideo(str, obj.attrs.src, obj.attrs.poster, obj.attrs.title);
      }
      return '';
    },
    /**
     * 解析b标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    bParser(obj, str) {
      // Google Docs 会用不加粗的 b 包裹全部内容
      if (/(?:^|;)\s*font-weight:\s*(?:normal|[1-4]00)\s*(?:;|$)/i.test(obj.attrs?.style || '')) {
        return str;
      }
      const strArr = str.split('\n');
      const ret = [];
      for (let i = 0; i < strArr.length; i++) {
        ret.push(this.formatEngine.convertB(strArr[i]));
      }
      return ret.join('\n');
    },
    /**
     * 解析i标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    iParser(obj, str) {
      const strArr = str.split('\n');
      const ret = [];
      for (let i = 0; i < strArr.length; i++) {
        ret.push(this.formatEngine.convertI(strArr[i]));
      }
      return ret.join('\n');
    },
    /**
     * 解析strike标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    strikeParser(obj, str) {
      const strArr = str.split('\n');
      const ret = [];
      for (let i = 0; i < strArr.length; i++) {
        ret.push(this.formatEngine.convertStrike(strArr[i]));
      }
      return ret.join('\n');
    },
    /**
     * 解析del标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    delParser(obj, str) {
      const strArr = str.split('\n');
      const ret = [];
      for (let i = 0; i < strArr.length; i++) {
        ret.push(this.formatEngine.convertDel(strArr[i]));
      }
      return ret.join('\n');
    },
    /**
     * 解析u标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    uParser(obj, str) {
      const strArr = str.split('\n');
      const ret = [];
      for (let i = 0; i < strArr.length; i++) {
        ret.push(this.formatEngine.convertU(strArr[i]));
      }
      return ret.join('\n');
    },
    /**
     * 解析a标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @param {ConversionMode} mode
     * @returns {string} str
     */
    aParser(obj, str, mode) {
      if (obj.attrs && obj.attrs.href) {
        return this.formatEngine.convertA(str, obj.attrs.href, mode === 'preview' ? obj.attrs : undefined);
      }
      // 没有 href 的 a 只是锚点（如 Word 标题的书签），仍需保留里面的内容
      return str;
    },
    /**
     * 解析sup标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    supParser(obj, str) {
      return this.formatEngine.convertSup(str);
    },
    /**
     * 解析sub标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    subParser(obj, str) {
      return this.formatEngine.convertSub(str);
    },
    /**
     * 解析td标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    tdParser(obj, str) {
      return this.formatEngine.convertTd(str);
    },
    /**
     * 解析tr标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    trParser(obj, str) {
      return this.formatEngine.convertTr(str);
    },
    /**
     * 解析th标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    thParser(obj, str) {
      return this.formatEngine.convertTh(str);
    },
    /**
     * 解析thead标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    theadParser(obj, str) {
      return this.formatEngine.convertThead(str);
    },
    /**
     * 解析table标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    tableParser(obj, str) {
      return this.formatEngine.convertTable(str);
    },
    /**
     * 解析li标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    liParser(obj, str) {
      return this.formatEngine.convertLi(str);
    },
    /**
     * 解析ul标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    ulParser(obj, str) {
      return this.formatEngine.convertUl(str);
    },
    /**
     * 解析ol标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    olParser(obj, str) {
      return this.formatEngine.convertOl(str, obj.attrs?.start);
    },
    /**
     * 解析strong标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    strongParser(obj, str) {
      return this.formatEngine.convertStrong(str);
    },
    /**
     * 解析hr标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    hrParser(obj, str) {
      return this.formatEngine.convertHr(str);
    },
    /**
     * 解析h1标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    h1Parser(obj, str) {
      return this.formatEngine.convertH1(str);
    },
    /**
     * 解析h2标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    h2Parser(obj, str) {
      return this.formatEngine.convertH2(str);
    },
    /**
     * 解析h3标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    h3Parser(obj, str) {
      return this.formatEngine.convertH3(str);
    },
    /**
     * 解析h4标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    h4Parser(obj, str) {
      return this.formatEngine.convertH4(str);
    },
    /**
     * 解析h5标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    h5Parser(obj, str) {
      return this.formatEngine.convertH5(str);
    },
    /**
     * 解析h6标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    h6Parser(obj, str) {
      return this.formatEngine.convertH6(str);
    },
    /**
     * 解析blockquote标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    blockquoteParser(obj, str) {
      return this.formatEngine.convertBlockquote(str.replace(/\n+/g, '\n'));
    },
    /**
     * 解析address标签
     * @param {HTMLElement} obj
     * @param {string} str 需要回填的字符串
     * @returns {string} str
     */
    addressParser(obj, str) {
      return this.formatEngine.convertAddress(str.replace(/\n+/g, '\n'));
    },
    // 样式解析器
    styleParser: {
      // 浏览器会把十六进制颜色写成 rgb(r, g, b)。
      parseColor(value = '') {
        const rgb = value.match(/^rgb\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\s*\)$/i);
        if (rgb) {
          const channels = rgb.slice(1).map(Number);
          return channels.every((channel) => channel <= 255) ? rgbToHex(...channels) : '';
        }
        return /^(?:#[\da-f]{3}(?:[\da-f]{3})?|[a-z]{3,20})$/i.test(value) ? value : '';
      },
      colorAttrParser(style) {
        return this.parseColor(style.match(/(?:^|;)\s*color:\s*([^;]+)/i)?.[1].trim());
      },
      // 识别字体大小 font-size
      sizeAttrParser(style) {
        const fontSize = style.match(/(?:^|;)\s*font-size:\s*([a-zA-Z0-9-]+?)\s*;/);
        if (fontSize && fontSize[1]) {
          let size = 0;
          if (/^\d{1,2}px$/.test(fontSize[1])) {
            size = fontSize[1].replace(/px/, '').trim();
          } else {
            switch (fontSize[1]) {
              case 'x-small':
                size = 10;
                break;
              case 'small':
                size = 12;
                break;
              case 'medium':
                size = 16;
                break;
              case 'large':
                size = 18;
                break;
              case 'x-large':
                size = 24;
                break;
              case 'xx-large':
                size = 32;
                break;
              default:
                size = '';
            }
          }
          return size > 0 ? size : '';
        }
        return '';
      },
      // 识别字体背景颜色 background-color
      bgColorAttrParser(style) {
        return this.parseColor(style.match(/(?:^|;)\s*background-color:\s*([^;]+)/i)?.[1].trim());
      },
    },
  },

  /**
   * 一个格式化引擎
   * 将字符串格式化成markdown语法的引擎
   **/
  mdFormatEngine: {
    convertColor(str, attr) {
      const $str = str.trim();
      if (!$str || /\n/.test($str)) {
        return $str;
      }
      return attr ? `!!${attr} ${$str}!!` : $str;
    },
    convertSize(str, attr) {
      const $str = str.trim();
      if (!$str || /\n/.test($str)) {
        return $str;
      }
      return attr ? `!${attr} ${$str}!` : $str;
    },
    convertBgColor(str, attr) {
      const $str = str.trim();
      if (!$str || /\n/.test($str)) {
        return $str;
      }
      return attr ? `!!!${attr} ${$str}!!!` : $str;
    },
    convertBr(str, attr) {
      return str + attr;
    },
    convertCode(str, isBlock = false) {
      if (/\n/.test(str) || isBlock) {
        // 围栏需要比代码里的反引号更长
        const longestFence = Math.max(2, ...(str.match(/`{3,}/g) || []).map((item) => item.length));
        const fence = '`'.repeat(longestFence + 1);
        return `${fence}\n${str.replace(/\n+$/, '')}\n${fence}`;
      }
      return `\`${str.replace(/`/g, '\\`')}\``;
    },
    // 强调符号与文字之间不能有空白，否则不会被识别为强调语法，因此把首尾空白移到符号外
    wrapText(str, symbol) {
      const text = str.trim();
      return text ? str.replace(text, () => `${symbol}${text}${symbol}`) : '';
    },
    convertB(str) {
      return this.wrapText(str, '**');
    },
    convertI(str) {
      return this.wrapText(str, '*');
    },
    convertU(str) {
      return /^\s*$/.test(str) ? '' : ` /${str}/ `;
    },
    convertImg(alt, src) {
      const $alt = alt && alt.length > 0 ? alt : 'image';
      return `![${$alt}](${src})`;
    },
    convertGraph(str, attr, data, obj) {
      const $str = str && str.length > 0 ? str : 'graph';
      let moreAttrs = '';
      if (obj) {
        try {
          const { attrs } = obj;
          Object.keys(attrs).forEach((prop) => {
            if (Object.prototype.hasOwnProperty.call(attrs, prop)) {
              if (prop.indexOf('data-graph-') >= 0 && attrs[prop]) {
                moreAttrs += ` ${prop}=${attrs[prop]}`;
              }
            }
          });
        } catch (error) {
          // console.log('error', error)
        }
      }
      return `![${$str}](${attr}){data-control=tapd-graph data-origin-xml=${data}${moreAttrs}}`;
    },
    convertVideo(str, src, poster, title) {
      const $title = title && title.length > 0 ? title : 'video';
      return `!video[${$title}](${src}){poster=${poster}}`;
    },
    convertA(str, attr, attrs) {
      const target = /^(_blank|parent|self|top)$/.test(attrs?.target) ? `{target=${attrs.target}}` : '';
      // 自动链接的 title 就是网址，写回时仍保留裸链接。
      if (str === attr && !target && (!attrs?.title || attrs.title === attr)) {
        return attrs ? str : `${str} `;
      }
      const title = attrs?.title ? ` "${attrs.title}"` : '';
      const $str = str.trim();
      if (!$str) {
        return $str;
      }
      return `[${$str}](${attr}${title})${target}`;
    },
    convertSup(str) {
      return `^${str.trim().replace(/\^/g, '\\^')}^`;
    },
    convertSub(str) {
      return `^^${str.trim().replace(/\^\^/g, '\\^\\^')}^^`;
    },
    convertTd(str) {
      return `~|${str
        .trim()
        .replace(/\|/g, '\\|')
        .replace(/\n{1,}/g, '<br>')
        .replace(/ /g, '~s~')} ~|`;
    },
    convertTh(str) {
      return this.convertTd(str);
    },
    convertTr(str) {
      if (/^\s*$/.test(str)) {
        return '';
      }
      // 单元格以「空格 + ~|」结尾，在这里合并相邻边界，避免把空单元格当成边界
      return `${str
        .trim()
        .replace(/\n/g, '')
        .replace(/ ~\|[ \t]*~\|/g, '~|')}\n`;
    },
    convertThead(str) {
      const $str = `${str.replace(/[ \t]+/g, '').replace(/~\|/g, '|')}\n`;
      const headsCount = /\|/.test($str) ? $str.replace(/\\\|/g, '').match(/\|/g).length - 1 : 0;
      return headsCount > 0 ? `${$str}|${':-:|'.repeat(headsCount)}\n` : $str;
    },
    convertTable(str) {
      let ret = `\n${str
        .replace(/[ \t]+/g, '')
        .replace(/~\|/g, '|')}\n`
        .replace(/\n{2,}/g, '\n')
        .replace(/\n[ \t]+\n/g, '\n')
        .replace(/~s~/g, ' ');
      if (!/\|:-:\|/.test(ret)) {
        const headerMatch = ret.match(/^\n[^\n]+\n/);
        if (headerMatch) {
          const pipeMatches = headerMatch[0].replace(/\\\|/g, '').match(/\|/g);
          if (pipeMatches) {
            const headsCount = pipeMatches.length - 1;
            ret = `\n|${' |'.repeat(headsCount)}\n|${':-:|'.repeat(headsCount)}${ret}`;
          }
        }
      }
      return ret;
    },
    convertLi(str) {
      return `- ${str.replace(/^\n/, '').replace(/\n+$/, '').replace(/\n+/g, '\n\t')}\n`;
    },
    convertUl(str) {
      return `${str}\n`;
    },
    convertOl(str, start) {
      const arr = str.split('\n');
      let index = /^\d{1,9}$/.test(start) ? Number(start) : 1;
      for (let i = 0; i < arr.length; i++) {
        if (/^- /.test(arr[i])) {
          arr[i] = arr[i].replace(/^- /, `${index}. `);
          index += 1;
        }
      }
      const $str = arr.join('\n');
      return `${$str}\n`;
    },
    convertStrong(str) {
      return this.wrapText(str, '**');
    },
    convertStrike(str) {
      return /^\s*$/.test(str) ? '' : `~~${str}~~`;
    },
    convertDel(str) {
      return /^\s*$/.test(str) ? '' : `~~${str}~~`;
    },
    convertHr(str) {
      return /^\s*$/.test(str) ? '\n\n----\n' : `\n\n----\n${str}`;
    },
    convertH1(str) {
      return `# ${str.trim().replace(/\n+$/, '')}\n\n`;
    },
    convertH2(str) {
      return `## ${str.trim().replace(/\n+$/, '')}\n\n`;
    },
    convertH3(str) {
      return `### ${str.trim().replace(/\n+$/, '')}\n\n`;
    },
    convertH4(str) {
      return `#### ${str.trim().replace(/\n+$/, '')}\n\n`;
    },
    convertH5(str) {
      return `##### ${str.trim().replace(/\n+$/, '')}\n\n`;
    },
    convertH6(str) {
      return `###### ${str.trim().replace(/\n+$/, '')}\n\n`;
    },
    convertBlockquote(str) {
      // 每一行都需要引用符号，否则列表、标题和代码块会跳出引用
      return `>${str.trim().replace(/\n/g, '\n>')}\n\n`;
    },
    convertAddress(str) {
      return this.convertBlockquote(str);
    },
  },
  /**
   * 清除整段的样式、方便编辑
   * 暂时先屏蔽字体色和背景色
   * @param {Array} htmlparsedArrays 由HTMLElement组成的数组
   */
  paragraphStyleClear(htmlparsedArrays) {
    for (let index = 0; index < htmlparsedArrays[0].children.length; index++) {
      const htmlItem = htmlparsedArrays[0].children[index];
      const stack = [htmlItem];
      let paragraphs = [];
      while (stack.length) {
        const temp = stack.shift();
        const childCount = this.notEmptyTagCount(temp);
        if (childCount === 1) {
          paragraphs.push(temp);
        } else if (childCount > 1) {
          for (let k = 0; k < temp.children.length; k++) {
            stack.push(temp.children[k]);
          }
        } else {
          if (paragraphs.length === 1) {
            this.clearChildColorAttrs(paragraphs.pop());
          }
          paragraphs = [];
        }
      }
      if (paragraphs.length === 1) {
        this.clearChildColorAttrs(paragraphs.pop());
      }
    }

    return htmlparsedArrays;
  },
  /**
   * 非空子元素数量
   */
  notEmptyTagCount(htmlItem) {
    if (
      !htmlItem ||
      htmlItem.voidElement ||
      (htmlItem.type === 'tag' && !htmlItem.children.length) ||
      (htmlItem.type === 'text' && !htmlItem.content.replace(/(\r|\n|\s)+/g, ''))
    ) {
      return 0;
    }

    if (htmlItem.children && htmlItem.children.length) {
      let res = 0;
      for (let index = 0; index < htmlItem.children.length; index++) {
        res += this.notEmptyTagCount(htmlItem.children[index]);
      }
      return res;
    }
    return 1;
  },
  clearChildColorAttrs(htmlItems) {
    const self = this;
    this.forEachHtmlParsedItems(htmlItems, (htmlItem) => {
      self.clearSelfNodeColorAttrs(htmlItem);
    });
  },
  clearSelfNodeColorAttrs(htmlItem) {
    if (htmlItem.attrs && htmlItem.attrs.style) {
      const styles = htmlItem.attrs.style.split(';');
      const newStyles = [];
      for (let index = 0; index < styles.length; index++) {
        if (styles[index] && styles[index].indexOf('color') === -1) {
          newStyles.push(styles[index]);
        }
      }
      if (newStyles.length) {
        htmlItem.attrs.style = `${newStyles.join(';')};`;
      } else {
        delete htmlItem.attrs.style;
      }
    }
  },
  forEachHtmlParsedItems(htmlItems, cb) {
    if (htmlItems) {
      cb(htmlItems);
      if (htmlItems.children && htmlItems.children.length) {
        for (let index = 0; index < htmlItems.children.length; index++) {
          this.forEachHtmlParsedItems(htmlItems.children[index], cb);
        }
      }
    }
  },
};

export default htmlParser;

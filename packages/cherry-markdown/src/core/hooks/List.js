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

const INDENT_SPACE_NUM = 4; // commonmark default use 1~4 spaces for indent
const TAB_SPACE_NUM = 4; // 1 tab === 4 space

// 缩进恢复和建树共用行首块缓存边界，尾随文字不改变归属，行内缓存以 ! 开头。
const blockCache = /(~~C\d+)I(\w+)_L\d+\$/;
const blockAtLineStart = new RegExp(`^${blockCache.source}`);
const blockAfterBlankLine = new RegExp(`\\n\\n(${blockCache.source})`, 'g');

function attrsToAttributeString(object) {
  if (typeof object !== 'object' && Object.keys(object).length < 1) {
    return '';
  }
  const attrs = ['']; // 为了join一步到位
  Object.keys(object).forEach((key) => {
    attrs.push(`${key}="${object[key]}"`);
  });
  return attrs.join(' ');
}

export function makeChecklist(text) {
  // 复选框不能跨行，否则替换标记会改变列表行与原文的对应关系。
  return text.replace(/^((?:|[\t ]+)[*+-]\s+)\[([^\S\r\n]|x)\]/gm, (whole, pre, test) => {
    const checkHtml = /\s/.test(test)
      ? '<span class="ch-icon ch-icon-square"></span>'
      : '<span class="ch-icon ch-icon-check"></span>';
    return `${pre}${checkHtml}`;
  });
}

// 缩进处理
function handleIndent(str, node) {
  const indentRegex = /^(\t|[ ])/;
  // mac下按tab键会同时插入空格+\t，这种情况下直接去掉空格
  let $str = str.replace(/^[ ]+(\t+)/, '$1');
  while (indentRegex.test($str)) {
    node.space += $str[0] === '\t' ? TAB_SPACE_NUM : 1;
    $str = $str.replace(indentRegex, '');
  }
  return $str;
}

// 序号样式处理
function getListStyle(m2) {
  if (/^en-[a-z]/.test(m2)) {
    return 'lower-alpha';
  }
  if (/^[a-z]/.test(m2)) {
    return 'lower-greek';
  }
  if (/^[一二三四五六七八九十]/.test(m2)) {
    return 'cjk-ideographic';
  }
  if (/^I/.test(m2)) {
    return 'upper-roman';
  }
  if (/^\+/.test(m2)) {
    return 'circle';
  }
  if (/^\*/.test(m2)) {
    return 'square';
  }
  return 'default';
}

// 标识符处理
function handleMark(str, node) {
  const listRegex =
    /^((([*+-]|\d+[.]|en-[a-z]\.|[a-z]\.|[I一二三四五六七八九十]+\.)[ \t]+)([^\r]*?)($|\n{2,}(?=\S)(?![ \t]*(?:[*+-]|\d+[.]|en-[a-z]\.|[a-z]\.|[I一二三四五六七八九十]+\.)[ \t]+)))/;
  const match = listRegex.exec(str);
  if (!match) {
    node.type = 'blank';
    return str;
  }
  const [, , marker, label, content] = match;
  node.type = /[*+-]/.test(marker) ? 'ul' : 'ol';
  node.listStyle = getListStyle(marker);
  node.start = Number(marker.replace('.', '')) || 1;
  node.contentColumn = node.space + label.length;
  for (let i = label.length; i < marker.length; i++) {
    node.contentColumn += marker[i] === '\t' ? TAB_SPACE_NUM - (node.contentColumn % TAB_SPACE_NUM) : 1;
  }
  return content;
}

class Node {
  // 列表树节点
  constructor() {
    this.index = 0;
    this.space = 0;
    this.type = '';
    this.start = 1;
    this.listStyle = '';
    this.strs = [];
    this.contentColumn = 0;
    this.parent = undefined;
    this.hasIndentedBlock = false;
    this.children = [];
    this.lines = 0;
  }
}

export default class List extends ParagraphBase {
  static HOOK_NAME = 'list';

  constructor({ config }) {
    super({ needCache: true });
    this.config = config || {};
    this.tree = [];
    this.emptyLines = 0;
    this.indentSpace = Math.max(this.config.indentSpace, 2);
  }

  addNode(node, current, parent, last) {
    if (node.type === 'blank') {
      const line = node.strs[0];
      if (node.space && this.isContainsCache(line)) {
        this.tree[last].hasIndentedBlock = true;
      }
      this.tree[last].strs.push(line);
    } else {
      this.tree[parent].children.push(current);
      node.parent = parent;
      this.tree[current] = node;
    }
  }

  buildTree(html, sentenceMakeFunc) {
    const text = html.replace(/^\n+/, '').replace(/~0$/, '').replace(/\n+$/, '');
    const items = makeChecklist(text).split('\n');
    // 只在分段时向前定位原文行首，避免任务标记替换后的长度影响签名。
    let lineNumber = 1;
    let offset = html.match(/^\n*/)[0].length;
    const lineStart = (index) => {
      while (lineNumber < index) {
        offset = html.indexOf('\n', offset) + 1;
        lineNumber++;
      }
      return offset;
    };
    const sections = [];
    this.tree = [new Node()];
    this.tree[0].space = -2;
    let start = 0;
    let last = 0;
    let root = 0;
    for (let i = 1; i <= items.length; i++) {
      const node = new Node();
      const line = handleMark(handleIndent(items[i - 1], node), node);
      if (start < 0) {
        if (node.type === 'blank' || node.space > 3) continue;
        // 新列表前的换行属于该段，保留原始空行数。
        start = lineStart(i);
        while (html[start - 1] === '\n') start--;
        this.tree[0] = new Node();
        this.tree[0].space = -2;
      }
      node.strs.push(sentenceMakeFunc(line).html);
      node.index = i;
      if (node.type === 'blank') {
        if (node.space && blockAtLineStart.test(line)) {
          // 续块回退缩进时沿父链寻找内容列，不满足任何一层则结束当前列表。
          let owner = last;
          while (owner && node.space < this.tree[owner].contentColumn) owner = this.tree[owner].parent;
          if (owner !== last) {
            const previous = this.tree[last].strs;
            if (previous[previous.length - 1] === '') previous.pop();
            if (!owner) {
              sections.push({ start, end: lineStart(i), root: this.tree[0] });
              start = -1;
              root = i;
              last = 0;
              continue;
            }
            // 父项的首段在子列表之前。续块及后续正文作为有序子节点保留在子列表之后。
            node.type = 'block';
            node.hasIndentedBlock = true;
            node.contentColumn = this.tree[owner].contentColumn;
            this.addNode(node, i, owner);
            last = i;
            continue;
          }
        }
        this.addNode(node, i, this.tree[last].parent, last);
      } else {
        if (this.tree[last].type === 'block') last = this.tree[last].parent;
        while (last > root && (!this.tree[last] || this.tree[last].space > node.space)) last -= 1;
        if (last <= root) last = 0;
        const { space } = node;
        const lastSpace = this.tree[last].space;
        if (space < lastSpace + this.indentSpace) {
          // 成为同级节点
          if (this.config.listNested && this.tree[last].type !== node.type) {
            this.addNode(node, i, last);
          } else {
            this.addNode(node, i, this.tree[last].parent);
          }
        } else if (space < lastSpace + this.indentSpace + INDENT_SPACE_NUM) {
          // 成为子节点
          this.addNode(node, i, last);
        } else {
          // 纯文本
          node.type = 'blank';
          this.addNode(node, i, this.tree[last].parent, last);
        }
        if (this.tree[i]) last = i;
      }
    }
    if (sections.length && start >= 0) sections.push({ start, end: html.length, root: this.tree[0] });
    return sections;
  }

  renderSubTree(node, children, type) {
    let lines = 0;
    const attr = {};
    const content = children.reduce((html, item) => {
      const child = this.tree[item];
      const itemAttr = {
        class: 'cherry-list-item',
      };
      const source = child.strs.length === 1 ? child.strs[0] : child.strs.join('\n');
      // 缩进块由列表接收，在段落外恢复，避免生成 <p><div>。
      const str = child.hasIndentedBlock
        ? this.makeExcludingCached(source, (text) => (text ? `<p>${text.replace(/\n/g, '<br>')}</p>` : ''))
        : `<p>${child.strs.length === 1 ? source : child.strs.join('<br>')}</p>`;
      // 行内图形和文字共享首行，只在统计该列表项时扣除。
      const counted =
        source.includes('~~C') && source.includes('!')
          ? source.replace(/(~~C\d+)I(!\w+)_L(\d+)\$/g, (key, owner, sign, lines) =>
              this.$cachedLayout(owner, sign)?.sharedLine ? `${owner}I${sign}_L${lines - 1}$` : key,
            )
          : source;
      child.lines += counted.includes('~~C') || counted.includes('\n') ? this.getLineCount(counted) : 1;
      if (type === 'block') {
        // 续块以占位符起始，首行已包含在缓存行数内。
        node.lines += child.lines - 1;
        return html + str;
      }
      const children = child.children.length ? this.renderTree(item) : '';
      node.lines += child.lines;
      lines += child.lines;
      // checklist 样式适配
      const checklistRegex = /<span class="ch-icon ch-icon-(square|check)"><\/span>/;
      if (checklistRegex.test(str)) {
        itemAttr.class += ' check-list-item';
      }
      return `${html}<li${attrsToAttributeString(itemAttr)}>${str}${children}</li>`;
    }, '');
    if (type === 'block') return content;
    if (node.parent === undefined) {
      // 根节点增加属性
      attr['data-lines'] = node.index === 0 ? lines + this.emptyLines : lines;
      attr['data-sign'] = this.sign;
    }
    if (children[0] && type === 'ol') {
      attr.start = this.tree[children[0]].start;
    }
    attr.class = `cherry-list__${this.tree[children[0]].listStyle}`;
    return `<${type}${attrsToAttributeString(attr)}>${content}</${type}>`;
  }

  renderTree(current) {
    let from = 0;
    const node = this.tree[current];
    const { children } = node;
    const html = children.reduce((html, item, index) => {
      if (index === 0) return html;
      if (this.tree[children[index]].type === this.tree[children[index - 1]].type) {
        return html;
      }
      const subTree = this.renderSubTree(node, children.slice(from, index), this.tree[children[index - 1]].type);
      from = index;
      return html + subTree;
    }, '');

    const childrenHtml = children.length
      ? this.renderSubTree(node, children.slice(from, children.length), this.tree[children[children.length - 1]].type)
      : '';

    return html + childrenHtml;
  }

  cacheTree(source) {
    this.emptyLines = source.startsWith('\n\n') ? 1 : 0;
    const html = this.renderTree(0);
    const key = this.pushCache(html, this.sign, this.tree[0].lines + this.emptyLines);
    return this.getCacheWithSpace(key, source);
  }

  toHtml(wholeMatch, sentenceMakeFunc) {
    const sections = this.buildTree(wholeMatch, sentenceMakeFunc);
    if (!sections.length) return this.cacheTree(wholeMatch);

    let cursor = 0;
    let result = '';
    for (const { start, end, root } of sections) {
      result += wholeMatch.slice(cursor, start).trimStart();
      const source = wholeMatch.slice(start, end);
      this.tree[0] = root;
      this.sign = this.$engine.hash(source);
      const cached = this.testHasCache(this.sign);
      result += cached ? this.getCacheWithSpace(cached, source) : this.cacheTree(source);
      cursor = end;
    }
    return result + wholeMatch.slice(cursor).trimStart().replace(/~0$/, '');
  }

  makeHtml(str, sentenceMakeFunc) {
    let $str = `${str}~0`;
    if (this.test($str)) {
      // 匹配边界前只恢复块级续行的缩进，行内占位符保持原样。
      if ($str.includes('\n\n~~C')) {
        $str = $str.replace(blockAfterBlankLine, (match, key, owner, sign) => {
          const indent = this.$cachedLayout(owner, sign)?.indent;
          return indent ? `\n\n${indent}${key}` : match;
        });
      }
      $str = $str.replace(this.RULE.reg, (wholeMatch) => {
        this.sign = this.$engine.hash(wholeMatch);
        const cached = this.testHasCache(this.sign);
        return cached ? this.getCacheWithSpace(cached, wholeMatch) : this.toHtml(wholeMatch, sentenceMakeFunc);
      });
    }
    $str = $str.replace(/~0$/g, '');
    return $str;
  }

  rule() {
    const ret = {
      begin: '(?:^|\n)(\n*)(([ ]{0,3}([*+-]|\\d+[.]|en-[a-z]\\.|[a-z]\\.|[I一二三四五六七八九十]+\\.)[ \\t]+)',
      content: '([^\\r]+?)',
      end: '(~0|\\n{2,}(?=\\S)(?![ \\t]*(?:[*+-]|\\d+[.]|en-[a-z]\\.|[a-z]\\.|[I一二三四五六七八九十]+\\.)[ \\t]+)))',
    };
    ret.reg = new RegExp(ret.begin + ret.content + ret.end, 'gm');
    return ret;
  }
}

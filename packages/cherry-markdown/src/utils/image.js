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

import { replaceInlineCode } from './inlineCode.js';

// 渲染和编辑共用指令边界。允许连续的 # 指令，不能截取普通标签的前缀。
const imagePatterns = {
  size: /#(?:[0-9]+(?:px|em|pt|pc|in|mm|cm|ex|%)|auto)(?![\p{L}\p{M}\p{N}_-])/gu,
  decoration: /#(?:border|shadow|radius|B|S|R)(?![\p{L}\p{M}\p{N}_-])/gu,
  alignment: /#(?:center|right|left|float-right|float-left)(?![\p{L}\p{M}\p{N}_-])/gu,
};

// 等长遮蔽，奇数个反斜杠转义 #，偶数个保留指令。渲染阶段行内代码已由 Hook 处理。
export function editableAlt(raw, inlineCode = true) {
  const alt = inlineCode ? replaceInlineCode(raw, (code) => code.replace(/#/g, '.')) : raw;
  return alt.replace(/\\+#?/g, (token) =>
    token.endsWith('#') && token.length % 2 === 0 ? `${token.slice(0, -1)}.` : token,
  );
}

const directive = new RegExp(
  Object.values(imagePatterns)
    .map((pattern) => pattern.source)
    .join('|'),
  'gu',
);

// 按原文顺序收集指令，保留描述里的空白、转义字符和代码。
export function parseAlt(raw, inlineCode = true) {
  const masked = editableAlt(raw, inlineCode);
  const directives = [];
  let start = raw.length;
  const text = raw.replace(directive, (token, index) => {
    if (masked[index] !== '#') return token;
    if (!directives.length) start = index;
    directives.push(token);
    return '';
  });
  return { text, directives, start };
}

const decorationAliases = new Map([
  ['border', '#B'],
  ['shadow', '#S'],
  ['radius', '#R'],
]);

// 编辑器读取语义状态，不依赖渲染后的 CSS 类名。
function layoutState(raw) {
  const alt = editableAlt(raw);
  const decorations = alt.match(imagePatterns.decoration) ?? [];
  const has = (name) => decorations.includes(`#${name}`) || decorations.includes(decorationAliases.get(name));
  return {
    alignment: imgAltHelper.$getAlignment(alt),
    border: has('border'),
    shadow: has('shadow'),
    radius: has('radius'),
  };
}

// 只替换选中的指令。返回相对描述起点的区间，供 CodeMirror 和 Milkdown 共用。
export function imageChanges(raw, { size, type }, { separator = ' ', inlineCode = true } = {}) {
  const alt = editableAlt(raw, inlineCode);
  const alias = decorationAliases.get(type);
  let kind = 'alignment';
  if (size !== undefined) kind = 'size';
  else if (alias) kind = 'decoration';
  const value = size ?? alias ?? (type === 'clear-align' ? '' : `#${type}`);
  if (kind === 'alignment' && value && value.match(imagePatterns.alignment)?.[0] !== value) return [];
  const matches = Array.from(alt.matchAll(imagePatterns[kind])).filter(
    ([token]) => !alias || token === `#${type}` || token === alias,
  );
  if (!matches.length) {
    if (!value) return [];
    const prefix = alt.endsWith('\\') ? ' ' : alt && separator;
    return [{ from: alt.length, to: alt.length, insert: prefix + value }];
  }
  const changes = [];
  for (const match of matches) {
    const from = match.index;
    const to = from + match[0].length;
    const insert = !alias && !changes.length ? value : '';
    const previous = changes[changes.length - 1];
    if (previous && !previous.insert && (previous.to === from || alt.slice(previous.to, from) === ' '))
      previous.to = to;
    else changes.push({ from, to, insert });
  }
  for (const change of changes) {
    const { from, to, insert } = change;
    if (insert) continue;
    // 不吞掉描述和下一条指令之间的空格，也不能让反斜杠紧贴闭合的 ]。
    if (alt[from - 1] === ' ' && alt[from - 2] !== '\\' && (to === alt.length || alt[to] === ' ')) change.from -= 1;
    if (alt[from - 1] === '\\' && to === alt.length) change.insert = ' ';
  }
  return changes;
}

// 连续操作时预览可能还没刷新，尺寸、装饰和对齐不能作为图片身份的一部分。
export function imageDescription(alt) {
  // DOM 中的 alt 已经由渲染器处理过转义和行内代码。
  return parseAlt(alt, false).text.replace(/\s+/g, ' ').trim();
}

const imgAltHelper = {
  patterns: imagePatterns,
  layoutState,
  parseAlt,
  editableAlt,
  imageChanges,
  /**
   * 提取alt部分的扩展属性
   * @param {string} alt 图片引用中的alt部分
   * @returns
   */
  processExtendAttributesInAlt(alt) {
    const info = editableAlt(alt, false).match(imagePatterns.size);
    if (!info) {
      return '';
    }
    let extendAttrs = '';
    const [width, height] = info;
    if (width) {
      extendAttrs = `width:${width.replace(/[ #]*/g, '')};`;
    }
    if (height) {
      extendAttrs += `height:${height.replace(/[ #]*/g, '')};`;
    }
    return extendAttrs;
  },

  /**
   * 提取alt部分的扩展样式
   * @param {string} alt 图片引用中的alt部分
   * @returns {{extendStyles:string, extendClasses:string}}
   */
  processExtendStyleInAlt(alt) {
    const result = {
      extendStyles: '',
      extendClasses: '',
    };
    this.$addDecorationStyle(result, alt);
    this.$addAlignmentStyle(result, alt);

    return result;
  },

  /**
   * 从alt中提取装饰样式信息添加到 result 中
   * @param result 返回结果
   * @param alt
   */
  $addDecorationStyle(result, alt) {
    const info = editableAlt(alt, false).match(imagePatterns.decoration);
    if (info) {
      for (let i = 0; i < info.length; i++) {
        switch (info[i]) {
          case '#border':
          case '#B':
            result.extendStyles += 'border:1px solid #888888;padding: 2px;box-sizing: border-box;';
            result.extendClasses += ' cherry-img-deco-border';
            break;
          case '#shadow':
          case '#S':
            result.extendStyles += 'box-shadow:0 2px 15px -5px rgb(0 0 0 / 50%);';
            result.extendClasses += ' cherry-img-deco-shadow';
            break;
          case '#radius':
          case '#R':
            result.extendStyles += 'border-radius: 15px;';
            result.extendClasses += ' cherry-img-deco-radius';
            break;
        }
      }
    }
  },

  /**
   * 从alt中提取对齐方式名称
   * @param {string} alt
   * @returns {string}
   */
  $getAlignment(alt) {
    return editableAlt(alt, false).match(imagePatterns.alignment)?.[0].slice(1) ?? '';
  },

  /**
   * 从alt中提取对齐方式样式信息添加到 result 中
   * @param result 返回对象
   * @param {string} alt
   */
  $addAlignmentStyle(result, alt) {
    const alignment = this.$getAlignment(alt);
    if (!alignment) {
      return;
    }
    switch (alignment) {
      case 'center':
        result.extendStyles += 'transform:translateX(-50%);margin-left:50%;display:block;';
        result.extendClasses += ' cherry-img-align-center';
        return;
      case 'right':
        result.extendStyles += 'transform:translateX(-100%);margin-left:100%;margin-right:-100%;display:block;';
        result.extendClasses += ' cherry-img-align-right';
        return;
      case 'left':
        result.extendStyles += 'transform:translateX(0);margin-left:0;display:block;';
        result.extendClasses += ' cherry-img-align-left';
        return;
      case 'float-right':
        result.extendStyles += 'float:right;transform:translateX(0);margin-left:0;display:block;';
        result.extendClasses += ' cherry-img-align-float-left';
        return;
      case 'float-left':
        result.extendStyles += 'float:left;transform:translateX(0);margin-left:0;display:block;';
        result.extendClasses += ' cherry-img-align-float-right';
        return;
      default:
        return;
    }
  },
};
export default imgAltHelper;

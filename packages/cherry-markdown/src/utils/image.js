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
    .map((pattern) => `(${pattern.source})`)
    .join('|'),
  'gu',
);
const decorationAliases = new Map([
  ['border', '#B'],
  ['shadow', '#S'],
  ['radius', '#R'],
]);

// 同一轮扫描提供渲染值和原文区间。遮蔽保持等长，编辑时始终使用原文偏移。
export function parseAlt(raw, inlineCode = true) {
  const ranges = [];
  const sizes = [];
  const decorations = [];
  let alignment = '';
  const masked = editableAlt(raw, inlineCode);
  const text = raw.replace(directive, (token, size, decoration, align, from) => {
    if (masked[from] !== '#') return token;
    let kind = 'alignment';
    if (size) {
      sizes.push(size.slice(1));
      kind = 'size';
    } else if (decoration) {
      decorations.push(decoration);
      kind = 'decoration';
    } else if (!alignment) alignment = align.slice(1);
    ranges.push({ token, kind, from, to: from + token.length });
    return '';
  });
  return { text, ranges, sizes, decorations, alignment, start: ranges[0]?.from ?? raw.length };
}

function layoutState(raw) {
  const { alignment, decorations } = parseAlt(raw);
  const has = (name) => decorations.includes(`#${name}`) || decorations.includes(decorationAliases.get(name));
  return { alignment, border: has('border'), shadow: has('shadow'), radius: has('radius') };
}

/**
 * 只替换选中的指令，返回相对描述起点的区间。
 * @param {string} raw 原始图片描述
 * @param {{size?: string, type?: string}} change 修改尺寸或切换样式
 * @param {{separator?: string, inlineCode?: boolean}} [options] 编辑器的分隔符和行内代码设置
 */
export function imageChanges(raw, { size, type }, { separator = ' ', inlineCode = true } = {}) {
  const { ranges } = parseAlt(raw, inlineCode);
  const alias = decorationAliases.get(type);
  let kind = 'alignment';
  if (size !== undefined) kind = 'size';
  else if (alias) kind = 'decoration';
  const value = size ?? alias ?? (type === 'clear-align' ? '' : `#${type}`);
  if (kind === 'alignment' && value && value.match(imagePatterns.alignment)?.[0] !== value) return [];
  const matches = ranges.filter(
    ({ kind: name, token }) => name === kind && (!alias || token === `#${type}` || token === alias),
  );
  if (!matches.length) {
    if (!value) return [];
    const prefix = raw.endsWith('\\') ? ' ' : raw && separator;
    return [{ from: raw.length, to: raw.length, insert: prefix + value }];
  }
  const changes = [];
  for (const { from, to } of matches) {
    const insert = !alias && !changes.length ? value : '';
    const previous = changes[changes.length - 1];
    if (previous && !previous.insert && (previous.to === from || raw.slice(previous.to, from) === ' '))
      previous.to = to;
    else changes.push({ from, to, insert });
  }
  for (const change of changes) {
    const { from, to, insert } = change;
    if (insert) continue;
    // 不吞掉描述和下一条指令之间的空格，也不能让反斜杠紧贴闭合的 ]。
    if (raw[from - 1] === ' ' && raw[from - 2] !== '\\' && (to === raw.length || raw[to] === ' ')) change.from -= 1;
    if (raw[from - 1] === '\\' && to === raw.length) change.insert = ' ';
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
  parseAlt(raw) {
    const { text, ranges, start } = parseAlt(raw);
    return { text, directives: ranges.map(({ token }) => token), start };
  },
  editableAlt,
  imageChanges,
  processExtendAttributesInAlt(alt, parsed = parseAlt(alt, false)) {
    const [width, height] = parsed.sizes;
    return (width ? `width:${width};` : '') + (height ? `height:${height};` : '');
  },

  processExtendStyleInAlt(alt, parsed = parseAlt(alt, false)) {
    const result = { extendStyles: '', extendClasses: '' };
    this.$addDecorationStyle(result, parsed.decorations);
    this.$addAlignmentStyle(result, parsed.alignment);
    return result;
  },

  $addDecorationStyle(result, info) {
    if (info.length) {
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

  $getAlignment(alt) {
    return parseAlt(alt, false).alignment;
  },

  $addAlignmentStyle(result, alignment) {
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

// 图片、音频和视频共用布局；渲染阶段行内代码已由 CodeBlock 处理。
export function imageStyle(alt) {
  if (!alt.includes('#')) return { style: '', classes: '' };
  const parsed = parseAlt(alt, false);
  const { extendStyles, extendClasses } = imgAltHelper.processExtendStyleInAlt(alt, parsed);
  const css = imgAltHelper.processExtendAttributesInAlt(alt, parsed) + extendStyles;
  return {
    style: css ? `style="${css}"` : '',
    classes: extendClasses ? ` class="${extendClasses}" ` : '',
  };
}

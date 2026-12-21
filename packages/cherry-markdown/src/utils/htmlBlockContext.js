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
import { Parser } from 'htmlparser2';
import { blockNames, getHtmlBlackList, whiteList } from './sanitize';

const BLOCK = new RegExp(`^(?:${blockNames})$`, 'i');
const HAS_BLOCK = new RegExp(`<(?:${blockNames}|script|style|textarea)(?=[\\s>])`, 'i');
// 列表结构和 Detail 语法自行分段，仅其内容节点可以承载段落内片段。
const STRUCTURAL = /^(?:ul|ol|dl|details)$/;
// 不改变原始文本、代码或表格内部的分段规则。
const PROTECTED = /^(?:pre|code|script|style|textarea|table)$/;

// 图后必须是标签、文末或段落边界，避免把列表、引用或分隔线吸入同一段。
const PARAGRAPH_BOUNDARY = /^[ \t]*(?:<|$|\n[ \t]*(?:<|\n|$))/;

// 空行折叠成一个换行。其余行数仍计入缓存，供同步滚动使用。
function getSpacing(space, tail, name) {
  // 换行和行首缩进一起消费，避免段落缓存重复计算缩进所在行。
  const before = space.includes('\n') ? space : '';
  const closing = tail.match(/^((?:[ \t]*\n){2,}[ \t]*)<\/([\w-]+)\s*>/);
  const after = closing && closing[2].toLowerCase() === name ? closing[1] : '';
  // split 得到的段数比换行数多 1，再扣除保留的那个换行。
  const extraLines = (gap) => (gap ? gap.split('\n').length - 2 : 0);
  return { before, after, lines: extraLines(before) + extraLines(after) };
}

/** 按源码顺序只解析相邻片段之间的 HTML。返回 undefined 时沿用原有分段。 */
export function createHtmlBlockContext(source, blackList = '') {
  const blocked = getHtmlBlackList(blackList);
  const stack = [];
  let parser;
  let parsedLength = 0;
  let gap;

  function onopentag(name) {
    // parser 的位置只计入已传入的 HTML，不包含跳过的图形。
    const start = parser.startIndex - parsedLength;
    const tag = gap.slice(start + 1, parser.endIndex - parsedLength);
    const allowed = start >= 0 && gap[start - 1] !== '\\' && whiteList.test(tag) && !blocked.test(tag);
    const protectedContent = stack[stack.length - 1]?.protectedContent || PROTECTED.test(name);
    stack.push({ name, allowed, protectedContent, contentStart: parser.endIndex + 1 });
  }

  return (from, start, end) => {
    gap = source.slice(from, start);
    if (!parser && !HAS_BLOCK.test(gap)) return;
    parser ??= new Parser({ onopentag, onclosetag: () => stack.pop() });
    parser.write(gap);
    const gapStart = parsedLength;
    parsedLength += gap.length;

    const parent = stack[stack.length - 1];
    if (!parent?.allowed || !BLOCK.test(parent.name) || STRUCTURAL.test(parent.name)) return;
    if (parent.protectedContent) return;

    const space = gap.slice(Math.max(0, parent.contentStart - gapStart));
    const tail = source.slice(end);
    if (/\S/.test(space) || !PARAGRAPH_BOUNDARY.test(tail)) {
      // 父容器已有正文，后续图形也保留原有分段。
      parent.allowed = false;
      return;
    }
    return getSpacing(space, tail, parent.name);
  };
}

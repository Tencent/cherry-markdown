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

/**
 * 按源码顺序处理已由语法 Hook 识别的独立片段。只把片段之间的 HTML 送入解析器，
 * 避免把片段内部标签当成外层容器。返回值描述片段在当前 HTML 段落中的位置。
 * @param {string} source
 * @param {string} [blackList] 禁用的 HTML 标签
 */
export function createHtmlBlockContext(source, blackList = '') {
  const blocked = getHtmlBlackList(blackList);
  const stack = [];
  let offset = 0;
  let parser;
  let gap = '';
  return (from, start, end) => {
    gap = source.slice(from, start);
    // 仅在片段外出现 HTML 块时启动解析。片段自身的标签不参与父级判定。
    if (!parser) {
      if (!HAS_BLOCK.test(gap)) return undefined;
      parser = new Parser({
        onopentag(name) {
          const tagStart = parser.startIndex - offset;
          const tag = gap.slice(tagStart + 1, parser.endIndex - offset);
          const allowed = tagStart >= 0 && gap[tagStart - 1] !== '\\' && whiteList.test(tag) && !blocked.test(tag);
          stack.push({ name, allowed, start: parser.endIndex + 1 });
        },
        onclosetag() {
          stack.pop();
        },
      });
    }
    parser.write(gap);
    const parent = stack[stack.length - 1];
    const previous = offset;
    offset += gap.length;
    if (
      !parent?.allowed ||
      !BLOCK.test(parent.name) ||
      STRUCTURAL.test(parent.name) ||
      stack.some(({ name }) => PROTECTED.test(name))
    ) {
      return undefined;
    }

    // 只折叠开标签或前一片段紧邻的空白，避免跨过正文或其他块。
    const space = gap.slice(Math.max(0, parent.start - previous));
    // 有其他正文时保留块级边界。图后只允许标签、文末或空行分隔的下一段。
    const tail = source.slice(end);
    if (/\S/.test(space) || !/^[ \t]*(?:<|$|\n[ \t]*(?:<|\n|$))/.test(tail)) {
      parent.allowed = false;
      return undefined;
    }
    const before = /\n[ \t]*\n/.test(space) ? space : '';
    const next = tail.match(/^((?:[ \t]*\n){2,}[ \t]*)<\/([\w-]+)\s*>/);
    const after = next && next[2].toLowerCase() === parent.name ? next[1] : '';
    // 折叠时保留一个换行，其余行数计入片段缓存供同步滚动使用。
    const extra = (value) => Math.max(0, (value.match(/\n/g) || []).length - 1);
    return { before, after, lines: extra(before) + extra(after) };
  };
}

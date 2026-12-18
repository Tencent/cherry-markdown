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
import { getIndent } from './lineFeed';
import { FENCE_QUOTE, LIST_MARKER } from './regexp';

const PREFIX = new RegExp(`^(${FENCE_QUOTE})([ \\t]*)(${LIST_MARKER.source}[ \\t]+)?`);
const FENCE = /^(`{3,}|(?:~T){3,}|~{3,})(.*)$/;

// 渲染与编辑器使用相同的原文范围，bodyTo 不包含结束围栏或容器外的第一行。
export function* codeFences(source) {
  if (!/`{3}|~{3}|(?:~T){3}/.test(source)) return;
  let open;
  let commentEnd = 0;
  // 只保留当前路径上的列表内容列，退回父项时无需回扫或重建列表树。
  const widths = [0];
  for (const { 0: line, index } of source.matchAll(/^.*$/gm)) {
    if (open) {
      const { quote, fence } = open;
      const listWidth = widths[widths.length - 1];
      const start = quote.length + (quote && line[quote.length] === ' ' ? 1 : 0);
      const { end, column } = getIndent(line, start);
      if (line.startsWith(quote) && (end === line.length || column >= listWidth)) {
        // 普通源码行不再解析列表和开始围栏。
        if (column - listWidth > 3 || !line.startsWith(fence, end)) continue;
        const closing = FENCE.exec(line.slice(end));
        if (!closing || closing[2].trim()) continue;
        yield { ...open, bodyTo: index, to: index + line.length, closed: true };
        open = null;
        continue;
      }
      // 退出容器时本行仍可能开始下一个代码块。
      yield { ...open, bodyTo: index, to: index, closed: false };
      open = null;
    }

    // 只跳过围栏外的完整注释（#885）。找不到 --> 时，后文也无需再搜索。
    if (index + line.length < commentEnd) continue;
    const insideComment = index < commentEnd;
    const [leading, quote, spaces, marker] = PREFIX.exec(line);
    const mayOpen = line[leading.length] === '`' || line[leading.length] === '~';
    if (insideComment || !mayOpen) {
      if (commentEnd !== -1) {
        const start = line.lastIndexOf('<!--');
        if (start >= 0 && index + start >= commentEnd) commentEnd = source.indexOf('-->', index + start + 4);
      }
      if (insideComment || (!marker && (widths.length === 1 || line.length === leading.length))) continue;
    }
    const { column } = getIndent(spaces, quote && spaces[0] === ' ' ? 1 : 0);
    const dedent = column < widths[widths.length - 1];
    while (column < widths[widths.length - 1]) widths.pop();
    const parent = widths[widths.length - 1];
    if (column - parent > 3) continue;
    if (marker) widths.push(getIndent(marker.replace(/\S/g, ' '), 0, column).column);
    if (!mayOpen) continue;
    const matched = FENCE.exec(line.slice(leading.length));
    if (!matched) continue;
    const [, fence, info] = matched;
    if (fence.startsWith('`') && info.includes('`')) continue;
    // 退回父项时只保留容器缩进，围栏自身的额外缩进不参与列表分层。
    const continuation = parent && (dedent || source[index - 2] === '\n');
    const prefix = continuation ? quote + ' '.repeat(parent) : quote;
    const bodyFrom = Math.min(index + line.length + 1, source.length);
    open = {
      from: index,
      bodyFrom,
      quote,
      leading,
      prefix: marker ? leading : prefix,
      fence,
      info,
      infoFrom: index + leading.length + fence.length,
    };
  }
  if (open) yield { ...open, bodyTo: source.length, to: source.length, closed: false };
}

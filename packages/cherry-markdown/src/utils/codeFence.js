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
  // 注释中的围栏不参与配对（#885），替换时保持原文偏移。
  const masked = source.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[`~]/g, ' '));
  let open;
  let listWidth = 0;
  for (const { 0: line, index } of masked.matchAll(/^.*$/gm)) {
    if (open) {
      const { quote, fence } = open;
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

    const [leading, quote, spaces, marker] = PREFIX.exec(line);
    const mayOpen = line[leading.length] === '`' || line[leading.length] === '~';
    if (!marker && !listWidth && !mayOpen) continue;
    const indent = quote ? spaces.replace(/^ /, '') : spaces;
    const width = getIndent(marker ? indent + marker.replace(/\S/g, ' ') : indent).column;
    if (marker) listWidth = width;
    else if (line.length > leading.length && width < listWidth) listWidth = 0;
    if (!mayOpen || width - listWidth > 3) continue;
    const matched = FENCE.exec(line.slice(leading.length));
    if (!matched) continue;
    const [, fence, info] = matched;
    if (fence.startsWith('`') && info.includes('`')) continue;
    // 列表标记或空行后的续行缩进需保留给 List。
    const bodyFrom = Math.min(index + line.length + 1, source.length);
    open = {
      from: index,
      bodyFrom,
      quote,
      leading,
      prefix: marker || (listWidth && source[index - 2] === '\n') ? leading : quote,
      fence,
      info,
      infoFrom: index + leading.length + fence.length,
    };
  }
  if (open) yield { ...open, bodyTo: source.length, to: source.length, closed: false };
}

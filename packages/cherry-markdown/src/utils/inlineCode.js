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

// 每个调用方独立持有全局正则，避免 test 的 lastIndex 影响后续匹配。
export const getInlineCodeReg = () => /(`+)(.+?(?:\n.+?)*?)\1/g;
export const escapedBacktick = /\\`/g;

// 与 CodeBlock.makeInlineCode 一样先跳过转义反引号，匹配位置始终对应原文。
export function replaceInlineCode(raw, render) {
  if (!raw.includes('`')) return raw;
  let result = '';
  let start = 0;
  for (const match of raw.replace(escapedBacktick, '..').matchAll(getInlineCodeReg())) {
    if (match[2].trim() === '`') continue;
    const end = match.index + match[0].length;
    result += raw.slice(start, match.index) + render(raw.slice(match.index, end), match[1].length);
    start = end;
  }
  return result + raw.slice(start);
}

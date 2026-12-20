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
import { parse, postprocess, preprocess } from 'micromark';
import { Parser } from 'htmlparser2';

// 使用原始输入判断空行、缩进、围栏和列表/引用边界。先替换保留字会改变波浪线围栏。
export function htmlFlows(source) {
  if (!/<[a-zA-Z!?/]/.test(source)) return [];
  const events = postprocess(
    parse()
      .document()
      .write(preprocess()(source, undefined, true)),
  );
  const blocks = [];
  let nesting = 0;
  for (const [action, token, context] of events) {
    if (['blockQuote', 'listOrdered', 'listUnordered'].includes(token.type)) {
      nesting += action === 'enter' ? 1 : -1;
    }
    if (action !== 'enter' || token.type !== 'htmlFlow') continue;
    blocks.push({
      start: token.start.offset,
      end: token.end.offset,
      line: token.start.line,
      last: token.end.line,
      nested: nesting > 0,
      raw: context.sliceSerialize(token),
    });
  }
  return blocks;
}

// 空行结束 HTML 语法块，但不应提前关闭浏览器中的容器。
// 仅为预览器合并同一顶层元素的片段；段落语法仍逐个处理其间的 Markdown。
export function groupHtmlFlows(source, blocks, hash) {
  const groups = [];
  let first;
  let depth = 0;
  const parser = new Parser({
    onopentag() {
      depth++;
    },
    onclosetag() {
      depth--;
    },
  });
  function group(end, last, block) {
    const sign = hash(source.slice(first.start, end));
    // 孤立的 </div> 不应提前结束预览外层，导致同一原始块的后续文本脱离签名。
    const wrapper = /^\s*<\/div\s*>/i.test(first.raw) ? 'section' : 'div';
    first.prefix = `<${wrapper} data-sign="${sign}" data-lines="${last - first.line + 1}">`;
    if (block) block.suffix = `</${wrapper}>`;
    first = undefined;
  }
  for (const block of blocks) {
    const previous = groups[groups.length - 1];
    if (block.nested) {
      groups.push(block);
      continue;
    }
    first ??= block;
    // 连续的原始块之间若只有空白，整段交给 SVG 清洗器，避免在图形内部的空行处截断。
    const join = depth && !previous.nested && !source.slice(previous.end, block.start).trim();
    if (join) {
      previous.raw += source.slice(previous.end, block.end);
      previous.end = block.end;
      previous.last = block.last;
    } else {
      groups.push(block);
    }
    parser.write(block.raw + '\n');
    if (!depth) group(block.end, block.last, join ? previous : block);
  }
  // 未配对的标签由 HTML 清洗器在文末补齐，签名覆盖所有后续内容。
  if (first) group(source.length, source.trimEnd().split('\n').length);
  return groups;
}

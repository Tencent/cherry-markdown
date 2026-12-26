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
import { scanSvgTags } from './svgTag';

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
  let svgStart;
  for (const [action, token, context] of events) {
    if (['blockQuote', 'listOrdered', 'listUnordered'].includes(token.type)) {
      nesting += action === 'enter' ? 1 : -1;
    }
    if (action !== 'enter') continue;
    // 多行起始标签可能被识别为段落，随后的图元却成为独立 HTML 块。
    // 只从段落开头追踪 SVG，避免把代码示例里的 <svg 当作起始标签。
    if (token.type === 'paragraph' && !nesting) {
      svgStart = /^<svg\s/i.test(source.slice(token.start.offset, token.start.offset + 5)) ? token.start : undefined;
    }
    if (token.type !== 'htmlFlow') continue;
    let start = token.start;
    if (svgStart && !nesting) {
      const prefix = source.slice(svgStart.offset, start.offset);
      const [opening, next] = scanSvgTags(prefix);
      if (
        opening?.type === 'begin' &&
        opening.end > 0 &&
        !next &&
        prefix.slice(0, opening.end).includes('\n') &&
        !prefix.slice(opening.end).trim()
      ) {
        start = svgStart;
      }
    }
    svgStart = undefined;
    blocks.push({
      start: start.offset,
      end: token.end.offset,
      line: start.line,
      last: token.end.line,
      nested: nesting > 0,
      raw: start === token.start ? context.sliceSerialize(token) : source.slice(start.offset, token.end.offset),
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

// 仅在原始 HTML 块的流式末尾暂缓显示尚未写完的容器结束标签。
// 每帧均基于原文重新判断，一旦变为正文或不匹配的标签就正常展示。
export function pendingSvgClose(source, blocks, hasCursor) {
  const end =
    hasCursor && source.endsWith('CHERRYFLOWSESSIONCURSOR')
      ? source.length - 'CHERRYFLOWSESSIONCURSOR'.length
      : source.length;
  const index = source.lastIndexOf('<', end - 1);
  if (index < 0) return -1;
  const tail = source.slice(index, end);
  if (!/^<(?:\/[a-zA-Z0-9-]*)?$/.test(tail)) return -1;
  const prefix = source.slice(0, index).trimEnd();
  if (!/<\/svg\s*>$/i.test(prefix)) return -1;
  // 空行会将独占一行的 SVG 分到容器外的 Markdown 块。仅接受紧邻原始块的
  // 图形，保留代码围栏、四空格缩进和普通段落里的字面标签。
  let previous;
  for (const block of blocks) {
    if (block.start >= prefix.length) break;
    previous = block;
  }
  if (!previous || previous.nested) return -1;
  if (previous.end < prefix.length) {
    const gap = prefix.slice(previous.end);
    if (!/^(?:[ \t]*\r?\n)+ {0,3}<svg(?=[\s>])[^\r\n]*<\/svg[ \t]*>$/i.test(gap)) return -1;
  }
  const stack = [];
  let closedSvg = false;
  const parser = new Parser({
    onopentag(name) {
      stack.push(name);
    },
    onclosetag(name, implied) {
      closedSvg = name === 'svg' && !implied;
      stack.pop();
    },
  });
  for (const block of blocks) {
    if (block.nested || block.start >= index) continue;
    parser.write(source.slice(block.start, Math.min(index, block.end)) + '\n');
  }
  if (previous.end < prefix.length) parser.write(prefix.slice(previous.end));
  if (!closedSvg) return -1;
  const name = stack[stack.length - 1];
  return name && /^(div|section|article|figure|center|p)$/.test(name) && `</${name}>`.startsWith(tail.toLowerCase())
    ? index
    : -1;
}

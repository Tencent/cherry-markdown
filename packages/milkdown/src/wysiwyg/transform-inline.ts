import type { MarkdownNode } from './markdown-tree.js';
import { nodeRange } from './markdown-tree.js';
import type { CherryInlineMatch } from './types.js';
import { cherryInlineMatchers } from './inline-syntax.js';
import { decodeTableText, isTableChartControlValue } from './table-chart-render-engine.js';

interface InlineSourceMatch extends CherryInlineMatch {
  textFrom?: number;
  textTo?: number;
}

const INLINE_MATCHERS = [
  ...cherryInlineMatchers,
  { type: 'cherry_emoji', pattern: /:[+\w-]+:/, attrs: () => ({}), groups: undefined },
];

function collectInlineMatches(source: string, original = source, withRanges = false): InlineSourceMatch[] {
  const matches: InlineSourceMatch[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    let selected:
      { descriptor: (typeof INLINE_MATCHERS)[number]; match: RegExpExecArray; from: number; to: number } | undefined;
    for (const descriptor of INLINE_MATCHERS) {
      const search = new RegExp(descriptor.pattern.source, withRanges ? 'gd' : 'g');
      search.lastIndex = cursor;
      const match = search.exec(source);
      if (!match) continue;
      const leading = descriptor.groups ? (match[descriptor.groups.leading]?.length ?? 0) : 0;
      const trailing = descriptor.groups?.trailing ? (match[descriptor.groups.trailing]?.length ?? 0) : 0;
      const from = match.index + leading;
      const to = match.index + match[0].length - trailing;
      if (!selected || from < selected.from || (from === selected.from && to > selected.to)) {
        selected = { descriptor, match, from, to };
      }
    }
    if (!selected) break;
    const { descriptor, match, from, to } = selected;
    const { indices } = match as RegExpExecArray & { indices?: Array<[number, number]> };
    const payload = descriptor.groups ? indices?.[descriptor.groups.text] : undefined;
    const captures =
      original === source
        ? match
        : (match.map((value, index) => {
            const range = indices?.[index];
            return range ? original.slice(range[0], range[1]) : value;
          }) as RegExpMatchArray);
    matches.push({
      from,
      to,
      type: descriptor.type,
      text: descriptor.groups ? captures[descriptor.groups.text] : undefined,
      attrs: descriptor.attrs?.(captures),
      source: original.slice(from, to),
      textFrom: payload?.[0],
      textTo: payload?.[1],
    });
    cursor = to;
  }
  return matches;
}

export function findCherryInlineMatches(source: string): CherryInlineMatch[] {
  return collectInlineMatches(source);
}

function decodeMarkdownText(value: string) {
  return value
    .replace(/&(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]+);/gi, (entity) => {
      const field = document.createElement('textarea');
      field.innerHTML = entity;
      return field.value;
    })
    .replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g, '$1');
}

function splitText(node: MarkdownNode, source = '', rawOverride?: string): MarkdownNode[] {
  const value = node.value ?? '';
  const range = nodeRange(node);
  const raw = rawOverride ?? (range ? source.slice(range.from, range.to) : value);
  // remark has already removed Markdown escapes. Match the original text when
  // it maps to this AST node, so escaped Cherry delimiters stay literal.
  const input = decodeMarkdownText(raw) === value ? raw : value;
  const matches = findCherryInlineMatches(input);
  if (!matches.length) return [node];
  const next: MarkdownNode[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.from > cursor) next.push({ type: 'text', value: decodeMarkdownText(input.slice(cursor, match.from)) });
    if (match.type === 'cherry_emoji') {
      next.push({ type: 'cherryEmoji', value: match.source, source: match.source });
    } else {
      next.push({
        type: match.type,
        children: splitText({ type: 'text', value: decodeMarkdownText(match.text ?? '') }, '', match.text),
        ...match.attrs,
      });
    }
    cursor = match.to;
  }
  if (cursor < input.length) next.push({ type: 'text', value: decodeMarkdownText(input.slice(cursor)) });
  return next;
}

/** Delimiters can surround existing Markdown nodes, including code and links. */
function joinInlineMarks(children: MarkdownNode[], source: string) {
  if (children.length < 3 || children.every((child) => child.type === 'text')) return children;
  const start = children[0] && nodeRange(children[0])?.from;
  const end = children.at(-1) && nodeRange(children.at(-1)!)?.to;
  if (start === undefined || end === undefined) return children;
  // Only text owns delimiters. Code, URLs and other structured nodes remain
  // intact inside a span, but cannot accidentally open/close one themselves.
  const input = source.slice(start, end).split('');
  for (const child of children) {
    const range = nodeRange(child);
    if (child.type !== 'text' && range) input.fill('\0', range.from - start, range.to - start);
  }
  const matches = collectInlineMatches(input.join(''), source.slice(start, end), true);
  const sliceText = (node: MarkdownNode, from: number, to: number): MarkdownNode => ({
    ...node,
    value: decodeMarkdownText(source.slice(from, to)),
    position: { start: { offset: from }, end: { offset: to } },
  });
  // Work from right to left so source positions and untouched siblings stay stable.
  for (const match of matches.reverse()) {
    if (match.textFrom === undefined || match.textTo === undefined) continue;
    const from = start + match.from;
    const to = start + match.to;
    const textFrom = start + match.textFrom;
    const textTo = start + match.textTo;
    const first = children.findIndex((node) => {
      const range = nodeRange(node);
      return node.type === 'text' && range && range.from <= from && textFrom <= range.to;
    });
    const last = children.findIndex((node) => {
      const range = nodeRange(node);
      return node.type === 'text' && range && range.from < to && to <= range.to;
    });
    if (first < 0 || last <= first) continue;
    const firstRange = nodeRange(children[first])!;
    const lastRange = nodeRange(children[last])!;
    const body = children.slice(first, last + 1).flatMap((node) => {
      const range = nodeRange(node);
      if (!range || range.to <= textFrom || textTo <= range.from) return [];
      return node.type === 'text'
        ? [sliceText(node, Math.max(textFrom, range.from), Math.min(textTo, range.to))]
        : [node];
    });
    children.splice(
      first,
      last - first + 1,
      ...(firstRange.from < from ? [sliceText(children[first], firstRange.from, from)] : []),
      { type: match.type, children: body, ...match.attrs },
      ...(to < lastRange.to ? [sliceText(children[last], to, lastRange.to)] : []),
    );
  }
  return children;
}

/** Remark parses Cherry media as a text prefix followed by an ordinary link. */
function joinMediaLinks(children: MarkdownNode[], source: string) {
  for (let index = 1; index < children.length; index += 1) {
    const link = children[index];
    const text = children[index - 1];
    if (link.type !== 'link' || text.type !== 'text') continue;
    const textRange = nodeRange(text);
    const linkRange = nodeRange(link);
    if (!textRange || textRange.to !== linkRange?.from) continue;
    const prefix = /(?<!\\)!(?:audio|video)$/.exec(source.slice(textRange.from, textRange.to));
    if (!prefix || !source.slice(linkRange.from, linkRange.to).includes('](')) continue;

    const following = children[index + 1];
    const after = following?.type === 'text' ? nodeRange(following) : undefined;
    const poster =
      after?.from === linkRange.to ? /^\{poster=[^}\r\n]+\}/.exec(source.slice(after.from, after.to)) : null;
    const from = textRange.from + prefix.index;
    const to = linkRange.to + (poster?.[0].length ?? 0);
    children[index - 1] = mediaAdjacentText(source, textRange.from, from);
    children[index] = {
      type: 'cherryMedia',
      source: source.slice(from, to),
      position: { start: { offset: from }, end: { offset: to } },
    };
    if (after && poster) children[index + 1] = mediaAdjacentText(source, to, after.to);
  }
}

function mediaAdjacentText(source: string, from: number, to: number): MarkdownNode {
  return {
    type: 'text',
    value: decodeMarkdownText(source.slice(from, to)),
    position: { start: { offset: from }, end: { offset: to } },
  };
}

/** Remark exposes inline tags separately; a preview must own the complete element. */
function joinInlineHtml(children: MarkdownNode[], source: string) {
  if (!children.some((node) => node.type === 'html')) return children;
  const openings = new Map<string, number[]>();
  const pairs = new Map<number, number>();
  children.forEach((node, index) => {
    if (node.type !== 'html') return;
    const value = String(node.value ?? '').trim();
    const tag = /^<(\/?)([A-Za-z][\w:-]*)(?=[\s/>])/.exec(value);
    if (!tag || value.endsWith('/>')) return;
    const name = tag[2]!.toLowerCase();
    const stack = openings.get(name) ?? [];
    if (tag[1]) {
      const opening = stack.pop();
      if (opening !== undefined) pairs.set(opening, index);
    } else {
      stack.push(index);
      openings.set(name, stack);
    }
  });
  const joined: MarkdownNode[] = [];
  for (let index = 0; index < children.length; index += 1) {
    const first = children[index]!;
    const endIndex = pairs.get(index);
    const last = endIndex === undefined ? undefined : children[endIndex];
    const start = nodeRange(first);
    const end = last && nodeRange(last);
    if (
      start &&
      end &&
      last &&
      endIndex !== undefined &&
      source.slice(start.from, start.to) === first.value &&
      source.slice(end.from, end.to) === last.value
    ) {
      const html = source.slice(start.from, end.to);
      joined.push({
        type: 'cherryHtmlInline',
        source: html,
        value: html,
        position: { start: first.position!.start, end: last.position!.end },
      });
      index = endIndex;
    } else joined.push(first);
  }
  return joined;
}

function endsWithLink(node: MarkdownNode | undefined): boolean {
  // ProseMirror's mark order can serialize a formatted link inside its marks.
  // Its following target still belongs to that final link, not ordinary text.
  while (node && ['strong', 'emphasis', 'delete'].includes(node.type)) node = node.children?.at(-1);
  return node?.type === 'link';
}

export function transformInline(node: MarkdownNode, source: string, root = false) {
  if (node.type === 'blockquote') {
    const first = node.children?.[0];
    const range = first?.type === 'paragraph' ? nodeRange(first) : undefined;
    const match = range && /^\[!([A-Za-z]+)\][ \t]*/.exec(source.slice(range.from, range.to));
    if (match) {
      const [, marker] = match;
      node.alertMarker = marker;
    }
  }
  if (node.type === 'image') {
    const range = nodeRange(node);
    const raw = range && /^!\[((?:\\.|[^\\[\]\n])*)\]/.exec(source.slice(range.from, range.to))?.[1];
    // Layout edits use the authored label. MDAST has already stripped marks
    // and decoded entities, which can turn literal text into Cherry directives.
    if (raw !== undefined) node.alt = raw;
    return;
  }
  if (node.type === 'table') {
    const firstCell = node.children?.[0]?.children?.[0];
    const first = firstCell?.children?.[0];
    const last = firstCell?.children?.at(-1);
    const start = first?.position?.start?.offset;
    const end = last?.position?.end?.offset;
    // The first cell is a data field: use its parser-owned source range so
    // Markdown marks and autolinks inside JSON do not consume literal bytes.
    let descriptor = '';
    if (typeof firstCell?.chartControl === 'string') descriptor = firstCell.chartControl;
    else if (start !== undefined && end !== undefined) {
      descriptor = decodeTableText(source.slice(start, end).trim().replace(/\\\|/g, '|'));
    }
    if (isTableChartControlValue(descriptor)) {
      // GFM autolink can otherwise turn a URL inside the JSON options into a
      // link mark, and `:map:` itself overlaps Cherry's emoji syntax. The
      // descriptor is control data, so keep it as one literal editable text
      // node while leaving every other table cell fully structured.
      if (firstCell) {
        // Recursive fragments already classified this cell using their own
        // source ranges. Retain that role when the parent tree is transformed.
        firstCell.chartControl = descriptor;
        firstCell.children = [{ type: 'text', value: descriptor }];
      }
      node.children?.forEach((row, rowIndex) =>
        row.children?.forEach((cell, cellIndex) => {
          // `:line:` and the other chart descriptors look like Cherry emoji
          // syntax. Keep the descriptor literal so the standard table remains
          // both editable and recognizable by the derived chart preview.
          if (rowIndex !== 0 || cellIndex !== 0) transformInline(cell, source);
        }),
      );
      return;
    }
  }
  if (!node.children) return;
  const flowContent =
    root ||
    ['blockquote', 'listItem', 'footnoteDefinition', 'cherryPanel', 'cherryCompoundItem', 'cherryDetail'].includes(
      node.type,
    );
  const isEmptyLine = (child: MarkdownNode) =>
    child.type === 'html' && /^\s*<br\s*\/?\s*>\s*$/i.test(child.value ?? '');
  if (['paragraph', 'tableCell'].includes(node.type) && node.children.length === 1 && isEmptyLine(node.children[0]!)) {
    node.children = [];
    return;
  }
  if (
    node.type === 'paragraph' &&
    node.children.length === 1 &&
    node.children[0]?.type === 'html' &&
    /^\s*<(?:address|article|aside|blockquote|details|div|figure|footer|form|h[1-6]|header|hr|iframe|main|nav|ol|p|pre|script|section|style|table|ul)\b/i.test(
      String(node.children[0].value ?? ''),
    )
  ) {
    const source = String(node.children[0].value ?? '');
    node.type = 'cherryHtmlBlock';
    node.source = source;
    node.value = source;
    delete node.children;
    return;
  }
  if (!flowContent) {
    node.children = joinInlineHtml(node.children, source);
    node.children = joinInlineMarks(node.children, source);
  }
  joinMediaLinks(node.children, source);
  const next: MarkdownNode[] = [];
  for (const child of node.children) {
    if (
      child.type === 'code' ||
      child.type === 'inlineCode' ||
      /^cherry(?:Panel|Detail|Diagram|NativeBlock|Toc|Frontmatter|LabelledMath)/.test(child.type)
    ) {
      next.push(child);
    } else if (child.type === 'html') {
      // Recursively parsed segments keep the same block/inline contract as
      // the initial Markdown tree, including the empty-paragraph placeholder.
      next.push(
        flowContent && isEmptyLine(child)
          ? { type: 'paragraph', children: [], position: child.position }
          : {
              type: flowContent ? 'cherryHtmlBlock' : 'cherryHtmlInline',
              value: child.value ?? '',
              source: child.value ?? '',
            },
      );
    } else if (child.type === 'text') {
      const value = child.value ?? '';
      if (!value) continue;
      const previous = next.at(-1);
      const target = endsWithLink(previous) ? /^\{target\s*=\s*([^}\s]+)\}/.exec(value) : null;
      if (target) {
        const range = nodeRange(child);
        const rawValue = range ? source.slice(range.from, range.to) : value;
        const rawTarget = /^\{target\s*=\s*([^}\s]+)\}/.exec(rawValue)?.[0] ?? target[0];
        next.push({
          type: 'cherryLinkTarget',
          source: rawTarget,
          target: String(target[1] ?? '').replace(/^['"]|['"]$/g, ''),
        });
        const remainder = value.slice(target[0].length);
        if (remainder) next.push(...splitText({ ...child, value: remainder }, '', rawValue.slice(rawTarget.length)));
      } else {
        next.push(...splitText(child, source));
      }
    } else {
      transformInline(child, source);
      next.push(child);
    }
  }
  node.children = next;
}

export function normalizeSoftBreaks(node: MarkdownNode) {
  if (!node.children) return;
  node.children = node.children.flatMap((child) => {
    if (child.type !== 'text') {
      normalizeSoftBreaks(child);
      return [child];
    }
    if (!/[\r\n]/.test(child.value ?? '')) return [child];
    const parts: MarkdownNode[] = [];
    // Markdown parsing has already removed syntactic line-end whitespace.
    // Any remaining spaces can come from entities and are literal content.
    (child.value ?? '').split(/\r\n|\r|\n/).forEach((value, index) => {
      if (index) parts.push({ type: 'break', data: { isInline: true } });
      if (value) parts.push({ type: 'text', value });
    });
    return parts;
  });
}

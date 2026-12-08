import { cherryInlineMatchers } from './inline-syntax.js';
import type { CherryInlineMatch } from './types.js';
import { canonicalPanelKind, panelSyntaxHandling } from './syntax-policy.js';
import { decodeTableText, isTableChartControlValue } from './table-chart-render-engine.js';
import { footnoteOrder } from './footnote-context.js';

interface MarkdownPosition {
  start?: { offset?: number };
  end?: { offset?: number };
}

export interface MarkdownNode {
  type: string;
  value?: string;
  children?: MarkdownNode[];
  position?: MarkdownPosition;
  [key: string]: unknown;
}

/** VFile context for recursive fragments in the same remark pipeline. */
export const CHERRY_FRAGMENT_CONTEXT = 'cherryMilkdownFragment';

interface ParseMarkdownOptions {
  supplementalDefinitions?: boolean;
  /** Fragments keep definition positions; only the whole document builds a footer. */
  fragment?: boolean;
  /** Fenced languages promoted from ordinary code into live visual blocks. */
  sourceBlockTypes?: readonly string[];
}

export type ParseMarkdown = (source: string, options?: ParseMarkdownOptions) => MarkdownNode[];

interface BlockMatch {
  from: number;
  to: number;
  syntax: 'frontmatter' | 'toc' | 'comment-reference' | 'panel' | 'detail' | 'diagram';
  source: string;
  diagramType?: string;
  value?: string;
}

const BLOCK_PATTERNS = [
  { syntax: 'toc' as const, pattern: /^[ \t]*(?:\[\[(?:toc|TOC)\]\]|【【(?:toc|TOC)】】|\[(?:toc|TOC)\])[ \t]*$/gm },
  { syntax: 'comment-reference' as const, pattern: /^[ \t]*\[(?!\^)[^\]\n]+?\]:[^\S\n]*[^\n]+$/gm },
];

const DEFAULT_SOURCE_BLOCK_TYPES = ['mermaid', 'plantuml', 'echarts'] as const;

// YAML frontmatter is only valid at the start of a Markdown document. Treating
// every pair of horizontal rules as frontmatter can swallow most of a long
// document, including fenced examples between those rules.
const FRONTMATTER_PATTERN = /^(?:\uFEFF)?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?=\r?\n|$)/;

// The Markdown parser owns literal boundaries, including indented/unclosed
// code, longer closing fences and code nested in lists or blockquotes.
function literalRanges(tree: MarkdownNode, source: string) {
  const ranges: Array<{ from: number; to: number }> = [];
  const visit = (node: MarkdownNode) => {
    if (['code', 'html', 'math', 'cherryLabelledMath'].includes(node.type)) {
      const range = nodeRange(node);
      if (range) {
        const lineStart = source.lastIndexOf('\n', range.from - 1) + 1;
        // A nested indented code node can start after the line's whitespace,
        // while a directive regex starts before it. Protect that prefix too.
        if (!source.slice(lineStart, range.from).trim()) range.from = lineStart;
        ranges.push(range);
      }
      return;
    }
    node.children?.forEach(visit);
  };
  visit(tree);
  return ranges;
}

function containsOffset(ranges: Array<{ from: number; to: number }>, offset: number) {
  return ranges.some((range) => range.from <= offset && offset < range.to);
}

function collectDelimitedBlocks(
  source: string,
  syntax: 'panel' | 'detail',
  openerPattern: RegExp,
  closerPattern: RegExp,
  protectedRanges: Array<{ from: number; to: number }>,
) {
  const matches: BlockMatch[] = [];
  openerPattern.lastIndex = 0;
  let opener: RegExpExecArray | null;
  while ((opener = openerPattern.exec(source))) {
    if (containsOffset(protectedRanges, opener.index)) continue;
    closerPattern.lastIndex = opener.index + opener[0].length;
    let closer: RegExpExecArray | null;
    while ((closer = closerPattern.exec(source))) {
      if (containsOffset(protectedRanges, closer.index)) continue;
      const to = closer.index + closer[0].length;
      matches.push({ from: opener.index, to, syntax, source: source.slice(opener.index, to) });
      openerPattern.lastIndex = to;
      break;
    }
  }
  return matches;
}

const INLINE_MATCHERS = [
  ...cherryInlineMatchers,
  { type: 'cherry_emoji', pattern: /:[+\w-]+:/, attrs: () => ({}), text: undefined, trailingGroup: undefined },
];

function collectBlocks(
  tree: MarkdownNode,
  source: string,
  protectedRanges: Array<{ from: number; to: number }>,
  sourceBlockTypes: readonly string[] = [],
) {
  const matches: BlockMatch[] = [];
  const visualTypes = new Map<string, string>();
  [...DEFAULT_SOURCE_BLOCK_TYPES, ...sourceBlockTypes].forEach((type) => {
    const normalized = type.trim();
    if (normalized && normalized.toLowerCase() !== 'tablechart') {
      visualTypes.set(normalized.toLowerCase(), normalized);
    }
  });
  tree.children?.forEach((node) => {
    if (node.type !== 'code') return;
    const range = nodeRange(node);
    if (!range) return;
    const raw = source.slice(range.from, range.to);
    const language = typeof node.lang === 'string' ? node.lang : undefined;
    const diagramType = language ? visualTypes.get(language.toLowerCase()) : undefined;
    if (!diagramType) return;
    matches.push({
      from: range.from,
      to: range.to,
      syntax: 'diagram',
      source: raw,
      diagramType,
      value: node.value ?? '',
    });
  });
  matches.push(
    ...collectDelimitedBlocks(
      source,
      'panel',
      /^[ \t]*:::[^:\n][^\n]*(?:\r?\n|$)/gm,
      /^[ \t]*:::[ \t]*(?=\r?$)/gm,
      protectedRanges,
    ),
    ...collectDelimitedBlocks(
      source,
      'detail',
      /^[ \t]*\+\+\+-?[ \t]+[^\n]+(?:\r?\n|$)/gm,
      /^[ \t]*\+\+\+[ \t]*(?=\r?$)/gm,
      protectedRanges,
    ),
  );
  const frontmatter = FRONTMATTER_PATTERN.exec(source);
  if (frontmatter) {
    matches.push({
      from: 0,
      to: frontmatter[0].length,
      syntax: 'frontmatter',
      source: frontmatter[0],
    });
  }
  for (const descriptor of BLOCK_PATTERNS) {
    descriptor.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = descriptor.pattern.exec(source))) {
      if (containsOffset(protectedRanges, match.index)) continue;
      matches.push({
        from: match.index,
        to: match.index + match[0].length,
        syntax: descriptor.syntax,
        source: match[0],
      });
    }
  }
  // Ordinary fenced code stays in Milkdown's structured `code_block` schema.
  // Only diagram languages are promoted to native visual nodes. Turning every
  // fence into an opaque source node makes direct code editing impossible and
  // causes newly inserted code blocks to change node type after synchronization.
  return matches
    .sort((left, right) => left.from - right.from || right.to - right.from - (left.to - left.from))
    .filter((match, index, all) => !all.slice(0, index).some((item) => item.from < match.to && match.from < item.to));
}

interface InlineSourceMatch extends CherryInlineMatch {
  textFrom?: number;
  textTo?: number;
}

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
      const leading = descriptor.type === 'cherry_emoji' ? 0 : (match[1]?.length ?? 0);
      const trailing = descriptor.trailingGroup ? (match[descriptor.trailingGroup]?.length ?? 0) : 0;
      const from = match.index + leading;
      const to = match.index + match[0].length - trailing;
      if (!selected || from < selected.from || (from === selected.from && to > selected.to)) {
        selected = { descriptor, match, from, to };
      }
    }
    if (!selected) break;
    const { descriptor, match, from, to } = selected;
    const { indices } = match as RegExpExecArray & { indices?: Array<[number, number]> };
    const payload = 'textGroup' in descriptor ? indices?.[descriptor.textGroup] : undefined;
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
      text: descriptor.text?.(captures),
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

function parseChildren(body: string, parse: ParseMarkdown): MarkdownNode[] {
  // ProseMirror forbids empty text nodes.  An empty compound item still needs
  // a legal block so its title/actions remain editable, but the paragraph must
  // have no text child rather than a synthetic `text('')` node.
  const children = parse(body);
  return children.length ? children : [{ type: 'paragraph', children: [] }];
}

export function offsetPositions(nodes: MarkdownNode[], offset: number) {
  const visit = (node: MarkdownNode) => {
    const start = node.position?.start?.offset;
    const end = node.position?.end?.offset;
    if (typeof start === 'number') node.position!.start!.offset = start + offset;
    if (typeof end === 'number') node.position!.end!.offset = end + offset;
    node.children?.forEach(visit);
  };
  nodes.forEach(visit);
  return nodes;
}

function parsePanel(source: string, parse: ParseMarkdown): MarkdownNode {
  const lines = source.split(/\r?\n/);
  const header = (lines.shift() ?? ':::panel').replace(/^\s*:::\s*/, '').trim();
  lines.pop();
  const [rawType = 'panel', ...titleParts] = header.split(/\s+/);
  const legacyCols = /^(\d+)cols$/i.exec(rawType);
  // Keep the spelling used by the author in `rawType` so a round-trip that
  // only changes the body can still emit `:::p`, `:::i`, etc.  The rendered
  // Cherry hook canonicalises those aliases (p -> primary, i -> info, ...),
  // so Milkdown must use the same canonical kind for its native class and
  // structured view.  Treating aliases as opaque native blocks used to add a
  // misleading “HTML 源码” control to ordinary Cherry panels.
  const kind = legacyCols ? 'cols' : canonicalPanelKind(rawType);
  const title = titleParts.join(' ');
  const body = lines.join('\n');
  const node: MarkdownNode = {
    type: 'cherryPanel',
    kind,
    rawType,
    title,
    source,
    originalBody: body,
  };
  if (kind === 'cols') {
    node.children = body.split(/^\s*::\s*$/gm).map((item) => ({
      type: 'cherryCompoundItem',
      role: 'column',
      label: '',
      children: parseChildren(item.trim(), parse),
    }));
  } else if (kind === 'tabs' || kind === 'timeline') {
    const segments = body.split(/^\s*::\s+([^\n]+)\s*$/gm);
    const items: MarkdownNode[] = [];
    for (let index = 1; index < segments.length; index += 2) {
      items.push({
        type: 'cherryCompoundItem',
        role: kind === 'tabs' ? 'tab' : 'timeline-item',
        label: segments[index]?.trim() ?? '',
        children: parseChildren((segments[index + 1] ?? '').trim(), parse),
      });
    }
    node.children = items.length
      ? items
      : [
          {
            type: 'cherryCompoundItem',
            role: kind === 'tabs' ? 'tab' : 'timeline-item',
            label: '',
            children: parseChildren(body, parse),
          },
        ];
  } else {
    node.children = parseChildren(body, parse);
  }
  return node;
}

function parseDetail(source: string, parse: ParseMarkdown): MarkdownNode {
  const lines = source.split(/\r?\n/);
  const header = (lines.shift() ?? '+++ Detail').trim();
  lines.pop();
  const firstOpen = /^\+\+\+-/.test(header);
  const firstTitle = header.replace(/^\+\+\+-?\s*/, '');
  const body = lines.join('\n');
  const segments = body.split(/^\s*(\+\+-?\s+[^\n]+)\s*$/gm);
  const items: MarkdownNode[] = [
    {
      type: 'cherryCompoundItem',
      role: 'detail-item',
      label: firstTitle,
      open: firstOpen,
      children: parseChildren((segments.shift() ?? '').trim(), parse),
    },
  ];
  for (let index = 0; index < segments.length; index += 2) {
    const itemHeader = segments[index] ?? '';
    items.push({
      type: 'cherryCompoundItem',
      role: 'detail-item',
      label: itemHeader.replace(/^\+\+-?\s*/, ''),
      open: /^\+\+-/.test(itemHeader),
      children: parseChildren((segments[index + 1] ?? '').trim(), parse),
    });
  }
  return { type: 'cherryDetail', children: items };
}

function createBlockNode(match: BlockMatch, parse: ParseMarkdown): MarkdownNode {
  if (match.syntax === 'panel') {
    const rawType =
      match.source
        .split(/\r?\n/, 1)[0]
        ?.replace(/^\s*:::\s*/, '')
        .trim()
        .split(/\s+/, 1)[0] ?? '';
    // A simple panel maps one-to-one to editable block content. Layout
    // directives rearrange or decorate their children (columns, tab radios,
    // timeline status/time/node markup), so rebuilding them as ProseMirror
    // NodeViews can silently diverge from Cherry. Keep those engine-owned and
    // edit their complete source inside the node instead.
    if (panelSyntaxHandling(rawType) !== 'structured') {
      return { type: 'cherryNativeBlock', source: match.source };
    }
    return parsePanel(match.source, parse);
  }
  if (match.syntax === 'detail') return parseDetail(match.source, parse);
  if (match.syntax === 'diagram') {
    return {
      type: 'cherryDiagram',
      diagramType: match.diagramType ?? 'diagram',
      source: match.source,
      value: match.value ?? '',
    };
  }
  if (match.syntax === 'comment-reference') {
    const parsed = /^\s*\[([^\]]+)\]:\s*(\S+)(?:\s+["'(](.*?)["')])?\s*$/.exec(match.source);
    return {
      type: 'cherryCommentDefinition',
      source: match.source,
      label: parsed?.[1] ?? '',
      url: parsed?.[2] ?? '',
      title: parsed?.[3] ?? '',
      position: { start: { offset: match.from }, end: { offset: match.to } },
    };
  }
  return { type: match.syntax === 'toc' ? 'cherryToc' : 'cherryFrontmatter', source: match.source };
}

function nodeRange(node: MarkdownNode) {
  const from = node.position?.start?.offset;
  const to = node.position?.end?.offset;
  return typeof from === 'number' && typeof to === 'number' ? { from, to } : null;
}

function replaceRootBlocks(
  tree: MarkdownNode,
  source: string,
  parse: ParseMarkdown,
  supplementalDefinitionsEnabled = true,
  sourceBlockTypes: readonly string[] = [],
) {
  if (!tree.children) return false;
  const originalChildren = tree.children;
  const protectedRanges = literalRanges(tree, source);
  const blocks = collectBlocks(tree, source, protectedRanges, sourceBlockTypes);
  if (!blocks.length) return false;
  const next: MarkdownNode[] = [];
  const transformRawNodes = (nodes: MarkdownNode[]) => {
    const root = { type: 'root', children: nodes };
    transformInline(root, source, true);
    return root.children;
  };
  const supplementalDefinitions = supplementalDefinitionsEnabled
    ? Array.from(source.matchAll(/^\[(?:\^)?[^\]\n]+\]:[^\n]*/gm))
        .filter((match) => !containsOffset(protectedRanges, match.index))
        .map((match) => match[0])
        .join('\n')
    : '';
  const linkDefinitions = new Map<string, { url: string; title?: string }>();
  for (const match of source.matchAll(/^\[(?!\^)([^\]\n]+)\]:\s*(\S+)(?:\s+["'(](.*?)["')])?\s*$/gm)) {
    if (containsOffset(protectedRanges, match.index)) continue;
    const rawUrl = match[2] ?? '';
    linkDefinitions.set(String(match[1]).toLowerCase(), {
      url: rawUrl.startsWith('<') && rawUrl.endsWith('>') ? rawUrl.slice(1, -1) : rawUrl,
      title: match[3],
    });
  }
  const resolveReferences = (nodes: MarkdownNode[], segment: string) => {
    const visit = (node: MarkdownNode) => {
      if (node.type === 'definition') {
        const range = nodeRange(node);
        node.type = 'cherryCommentDefinition';
        node.source = range
          ? segment.slice(range.from, range.to)
          : `[${String(node.label ?? '')}]: ${String(node.url ?? '')}`;
        return;
      }
      if (node.type === 'linkReference' || node.type === 'imageReference') {
        const definition = linkDefinitions.get(String(node.identifier ?? node.label ?? '').toLowerCase());
        if (definition) {
          node.type = node.type === 'linkReference' ? 'link' : 'image';
          node.url = definition.url;
          node.title = definition.title;
        }
      }
      node.children?.forEach(visit);
    };
    nodes.forEach(visit);
    return nodes;
  };
  const parseSegment = (segment: string, baseOffset: number) => {
    if (!segment) return [];
    // Reuse complete parsed blocks, retaining document-wide reference context
    // and absolute positions. Only a directive cutting through an original
    // node requires another parse of the remaining source.
    const segmentEnd = baseOffset + segment.length;
    const overlapping = originalChildren.filter((node) => {
      const range = nodeRange(node);
      return range && range.from < segmentEnd && baseOffset < range.to;
    });
    if (
      overlapping.length &&
      overlapping.every((node) => {
        const range = nodeRange(node)!;
        return range.from >= baseOffset && range.to <= segmentEnd;
      })
    ) {
      return transformRawNodes(resolveReferences(overlapping, source));
    }
    const omitSyntheticEmptyParagraphs = (nodes: MarkdownNode[]) =>
      nodes.filter(
        (node) =>
          node.type !== 'paragraph' ||
          Boolean(node.position) ||
          Boolean(node.value?.length) ||
          Boolean(node.children?.length),
      );
    const fallback = () =>
      transformRawNodes(
        originalChildren.filter((node) => {
          const range = nodeRange(node);
          return range && range.from >= baseOffset && range.to <= baseOffset + segment.length;
        }),
      );
    if (!supplementalDefinitions) {
      const nodes = omitSyntheticEmptyParagraphs(
        resolveReferences(parse(segment, { supplementalDefinitions: false }), segment),
      );
      return nodes.length || !segment.trim() ? offsetPositions(nodes, baseOffset) : fallback();
    }
    const separator = '\n\n';
    const nodes = parse(`${segment}${separator}${supplementalDefinitions}`, { supplementalDefinitions: false });
    const resolved = omitSyntheticEmptyParagraphs(
      resolveReferences(
        nodes.filter((node) => {
          const from = node.position?.start?.offset;
          return typeof from !== 'number' || from < segment.length + separator.length;
        }),
        segment,
      ),
    );
    return resolved.length || !segment.trim() ? offsetPositions(resolved, baseOffset) : fallback();
  };
  let sourceCursor = 0;
  for (const block of blocks) {
    if (block.from > sourceCursor) next.push(...parseSegment(source.slice(sourceCursor, block.from), sourceCursor));
    next.push({
      ...createBlockNode(block, parse),
      position: { start: { offset: block.from }, end: { offset: block.to } },
    });
    sourceCursor = block.to;
  }
  if (sourceCursor < source.length) next.push(...parseSegment(source.slice(sourceCursor), sourceCursor));
  tree.children = next;
  return true;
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
    if (!tag || /\/>$/.test(value)) return;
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

function transformInline(node: MarkdownNode, source: string, root = false) {
  if (node.type === 'blockquote') {
    const first = node.children?.[0];
    const range = first?.type === 'paragraph' ? nodeRange(first) : undefined;
    const match = range && /^\[!([A-Za-z]+)\][ \t]*/.exec(source.slice(range.from, range.to));
    if (match) {
      const [, marker] = match;
      node.alertMarker = marker;
    }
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
      const target = previous?.type === 'link' ? /^\{target\s*=\s*([^}\s]+)\}/.exec(value) : null;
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

/**
 * Capture document order before native blocks become opaque. Recursive
 * fragments receive definition context through the same GFM tokenizer, so
 * escaped/undefined references stay literal instead of being scanned again.
 */
function readFootnoteNumbers(tree: MarkdownNode) {
  const numbers = new Map<string, number>();
  const visit = (node: MarkdownNode) => {
    if (node.type === 'footnoteReference') {
      const label = String(node.label ?? node.identifier ?? '');
      if (!numbers.has(label)) numbers.set(label, numbers.size + 1);
    }
    node.children?.forEach(visit);
  };
  visit(tree);
  return numbers;
}

function normalizeFootnoteReferences(tree: MarkdownNode, numbers: ReadonlyMap<string, number>) {
  const visit = (node: MarkdownNode): MarkdownNode => {
    if (node.type === 'footnoteReference' || node.type === 'cherryFootnoteReference') {
      const label = String(node.label ?? node.identifier ?? '');
      return {
        ...node,
        type: 'cherryFootnoteReference',
        label,
        number: numbers.get(label) ?? Number(node.number ?? 0),
      };
    }
    if (!node.children) return node;
    return { ...node, children: node.children.map(visit) };
  };
  if (tree.children) tree.children = tree.children.map(visit);
}

/**
 * Definitions belong to the document footer. Markdown blank lines separate
 * blocks; they are not editable paragraphs. Adding a placeholder here would
 * serialize as content and grow another paragraph on every reload.
 */
function relocateFootnoteDefinitions(tree: MarkdownNode, numbers: ReadonlyMap<string, number>) {
  if (!tree.children?.some((child) => child.type === 'footnoteDefinition')) return;
  const body: MarkdownNode[] = [];
  const definitions: MarkdownNode[] = [];
  for (const child of tree.children) {
    if (child.type === 'footnoteDefinition') {
      definitions.push(child);
      continue;
    }
    body.push(child);
  }
  definitions.sort(
    (left, right) =>
      footnoteOrder(String(left.label ?? left.identifier ?? ''), numbers) -
      footnoteOrder(String(right.label ?? right.identifier ?? ''), numbers),
  );
  tree.children = [...body, ...definitions];
}

function normalizeSoftBreaks(node: MarkdownNode) {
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

export function transformCherryWysiwygTree(
  tree: MarkdownNode,
  source: string,
  parse: ParseMarkdown = () => [],
  options: ParseMarkdownOptions = {},
) {
  const footnoteNumbers = readFootnoteNumbers(tree);
  const labelledMath = (node: MarkdownNode) => {
    if (node.type === 'cherryLabelledMathSource') {
      const lines = (node.value ?? '').split(/\r?\n/);
      const label = (lines.shift() ?? '').replace(/\$\$[ \t]*$/, '');
      lines.pop();
      node.type = 'cherryLabelledMath';
      node.children = [
        { type: 'paragraph', children: parse(label)[0]?.children ?? [{ type: 'text', value: label }] },
        { type: 'math', value: lines.join('\n') },
      ];
      delete node.value;
    } else node.children?.forEach(labelledMath);
  };
  labelledMath(tree);
  // Recursive fragments already ran this pipeline. Only reused raw roots
  // need inline conversion; decoded fragment text must never be scanned again.
  const replaced = replaceRootBlocks(
    tree,
    source,
    parse,
    options.supplementalDefinitions ?? true,
    options.sourceBlockTypes ?? [],
  );
  normalizeFootnoteReferences(tree, footnoteNumbers);
  if (!options.fragment) relocateFootnoteDefinitions(tree, footnoteNumbers);
  if (!replaced) transformInline(tree, source, true);
  normalizeSoftBreaks(tree);
  return tree;
}

import { cherryInlineMatchers } from './inline-syntax.js';
import type { CherryInlineMatch } from './types.js';
import { canonicalPanelKind, panelSyntaxHandling } from './syntax-policy.js';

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

interface ParseMarkdownOptions {
  supplementalDefinitions?: boolean;
  /** Fenced languages promoted from ordinary code into live visual blocks. */
  sourceBlockTypes?: readonly string[];
}

export type ParseMarkdown = (source: string, options?: ParseMarkdownOptions) => MarkdownNode[];

interface BlockMatch {
  from: number;
  to: number;
  syntax: 'frontmatter' | 'toc' | 'comment-reference' | 'panel' | 'detail' | 'diagram' | 'native';
  source: string;
  diagramType?: string;
  value?: string;
}

const BLOCK_PATTERNS = [
  { syntax: 'toc' as const, pattern: /^[ \t]*(?:\[\[(?:toc|TOC)\]\]|【【(?:toc|TOC)】】|\[(?:toc|TOC)\])[ \t]*$/gm },
  { syntax: 'comment-reference' as const, pattern: /^[ \t]*\[(?!\^)[^\]\n]+?\]:[^\S\n]*[^\n]+$/gm },
  {
    syntax: 'native' as const,
    // Cherry also accepts "label:$$" blocks, which remark-math cannot model
    // and must stay native. A plain $$ block is standard math and should use
    // the structured MathLive NodeView instead of a source-only fallback.
    pattern: /^[ \t]*[^\s`$][^\n`$]*\$\$[ \t]*\n[\s\S]*?^\$\$[ \t]*$/gm,
  },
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
    if (node.type === 'code' || node.type === 'html') {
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

export function findCherryInlineMatches(source: string): CherryInlineMatch[] {
  const matches: CherryInlineMatch[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    let selected:
      { descriptor: (typeof INLINE_MATCHERS)[number]; match: RegExpExecArray; from: number; to: number } | undefined;
    for (const descriptor of INLINE_MATCHERS) {
      const search = new RegExp(descriptor.pattern.source, 'g');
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
    matches.push({
      from,
      to,
      type: descriptor.type,
      text: descriptor.text?.(match),
      attrs: descriptor.attrs?.(match),
      source: source.slice(from, to),
    });
    cursor = to;
  }
  return matches;
}

function parseChildren(body: string, parse: ParseMarkdown): MarkdownNode[] {
  // ProseMirror forbids empty text nodes.  An empty compound item still needs
  // a legal block so its title/actions remain editable, but the paragraph must
  // have no text child rather than a synthetic `text('')` node.
  return parse(body).length ? parse(body) : [{ type: 'paragraph', children: [] }];
}

function offsetPositions(nodes: MarkdownNode[], offset: number) {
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
  return { type: 'cherryDetail', source, originalBody: body, children: items };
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
  if (match.syntax === 'native') return { type: 'cherryNativeBlock', source: match.source };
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
  if (!tree.children) return;
  const originalChildren = tree.children;
  const protectedRanges = literalRanges(tree, source);
  const blocks = collectBlocks(tree, source, protectedRanges, sourceBlockTypes);
  if (!blocks.length) return;
  const next: MarkdownNode[] = [];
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
      return resolveReferences(overlapping, source);
    }
    const omitSyntheticEmptyParagraphs = (nodes: MarkdownNode[]) =>
      nodes.filter(
        (node) => node.type !== 'paragraph' || Boolean(node.value?.length) || Boolean(node.children?.length),
      );
    const fallback = () =>
      originalChildren.filter((node) => {
        const range = nodeRange(node);
        return range && range.from >= baseOffset && range.to <= baseOffset + segment.length;
      });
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
    next.push(createBlockNode(block, parse));
    sourceCursor = block.to;
  }
  if (sourceCursor < source.length) next.push(...parseSegment(source.slice(sourceCursor), sourceCursor));
  tree.children = next;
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

/** Remark parses Cherry media as a text prefix followed by an ordinary link. */
function joinMediaLinks(children: MarkdownNode[], source: string) {
  for (let index = 1; index < children.length; index += 1) {
    const link = children[index];
    const text = children[index - 1];
    if (link.type !== 'link' || text.type !== 'text') continue;
    const textRange = nodeRange(text);
    const linkRange = nodeRange(link);
    if (!textRange || !linkRange || textRange.to !== linkRange.from) continue;
    const prefix = /(?<!\\)!(?:audio|video)$/.exec(source.slice(textRange.from, textRange.to));
    if (!prefix || !source.slice(linkRange.from, linkRange.to).includes('](')) continue;

    const following = children[index + 1];
    const after = following?.type === 'text' ? nodeRange(following) : undefined;
    const poster = after?.from === linkRange.to ? /^\{poster=[^}\r\n]+\}/.exec(source.slice(after.from, after.to)) : null;
    const from = textRange.from + prefix.index;
    const to = linkRange.to + (poster?.[0].length ?? 0);
    children[index - 1] = mediaAdjacentText(source, textRange.from, from);
    children[index] = { type: 'cherryMedia', source: source.slice(from, to) };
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

function transformInline(node: MarkdownNode, source: string, root = false) {
  if (node.type === 'table') {
    const firstCell = node.children?.[0]?.children?.[0];
    const text = (child: MarkdownNode): string => child.value ?? child.children?.map(text).join('') ?? '';
    const descriptor = firstCell?.children?.map(text).join('').trim() ?? '';
    if (/^:\w+:(?:\s*\{[\s\S]*\})?\s*$/.test(descriptor)) {
      // GFM autolink can otherwise turn a URL inside the JSON options into a
      // link mark, and `:map:` itself overlaps Cherry's emoji syntax. The
      // descriptor is control data, so keep it as one literal editable text
      // node while leaving every other table cell fully structured.
      if (firstCell) firstCell.children = [{ type: 'text', value: descriptor }];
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
  joinMediaLinks(node.children, source);
  const next: MarkdownNode[] = [];
  for (const child of node.children) {
    if (
      child.type === 'code' ||
      child.type === 'inlineCode' ||
      /^cherry(?:Panel|Detail|Diagram|NativeBlock|Toc|Frontmatter)/.test(child.type)
    ) {
      next.push(child);
    } else if (child.type === 'html') {
      next.push({
        type: root ? 'cherryHtmlBlock' : 'cherryHtmlInline',
        value: child.value ?? '',
        source: child.value ?? '',
      });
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
 * The full Cherry manual is split into independently parsed segments so that
 * diagrams and other native blocks can stay opaque. Milkdown's GFM parser
 * needs the footnote definitions in the same parse operation as their
 * references; when a segment is parsed recursively it can therefore return a
 * literal `[^label]` text node even though the original document had a valid
 * footnote AST node. Normalize that boundary here, after all segment merging,
 * so a parser quirk cannot leak into the editor document.
 */
function normalizeFootnoteReferences(tree: MarkdownNode, source: string) {
  const numbers = new Map<string, number>();
  for (const match of source.matchAll(/\[\^([^\]\n]+)\](?!:)/g)) {
    const label = String(match[1] ?? '');
    if (!numbers.has(label)) numbers.set(label, numbers.size + 1);
  }
  if (!numbers.size) return;

  const skipped = new Set([
    'code',
    'inlineCode',
    'cherryDiagram',
    'cherryNativeBlock',
    'cherryHtmlBlock',
    'cherryHtmlInline',
  ]);
  const expandText = (node: MarkdownNode): MarkdownNode[] => {
    const value = String(node.value ?? '');
    const parts: MarkdownNode[] = [];
    let cursor = 0;
    const pattern = /\[\^([^\]\n]+)\](?!:)/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(value))) {
      const label = String(match[1] ?? '');
      const number = numbers.get(label);
      if (!number) continue;
      if (match.index > cursor) parts.push({ ...node, value: value.slice(cursor, match.index) });
      parts.push({
        type: 'cherryFootnoteReference',
        label,
        number,
      });
      cursor = match.index + match[0].length;
    }
    if (!parts.length) return [node];
    if (cursor < value.length) parts.push({ ...node, value: value.slice(cursor) });
    return parts;
  };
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
    if (node.type === 'text') return expandText(node)[0] ?? node;
    if (skipped.has(node.type)) return node;
    if (!node.children) return node;
    const children = node.children.flatMap((child) => (child.type === 'text' ? expandText(child) : [visit(child)]));
    return { ...node, children };
  };
  if (tree.children) {
    tree.children = tree.children.flatMap((child) => (child.type === 'text' ? expandText(child) : [visit(child)]));
  }
}

/**
 * Cherry renders footnote definitions in one footer after the document and
 * leaves an ordinary blank line where the definition source was written.
 * Keep that visual contract while retaining Milkdown's structured, editable
 * footnote_definition nodes at the end of the ProseMirror document.
 */
function relocateFootnoteDefinitions(tree: MarkdownNode) {
  if (!tree.children?.some((child) => child.type === 'footnoteDefinition')) return;
  const body: MarkdownNode[] = [];
  const definitions: MarkdownNode[] = [];
  let inDefinitionGroup = false;
  for (const child of tree.children) {
    if (child.type === 'footnoteDefinition') {
      definitions.push(child);
      if (!inDefinitionGroup) body.push({ type: 'paragraph', children: [] });
      inDefinitionGroup = true;
      continue;
    }
    inDefinitionGroup = false;
    body.push(child);
  }
  tree.children = [...body, ...definitions];
}

export function transformCherryWysiwygTree(
  tree: MarkdownNode,
  source: string,
  parse: ParseMarkdown = () => [],
  options: ParseMarkdownOptions = {},
) {
  replaceRootBlocks(tree, source, parse, options.supplementalDefinitions ?? true, options.sourceBlockTypes ?? []);
  normalizeFootnoteReferences(tree, source);
  relocateFootnoteDefinitions(tree);
  transformInline(tree, source, true);
  return tree;
}

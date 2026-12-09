import type { MarkdownNode, ParseMarkdown } from './markdown-tree.js';
import { nodeRange, offsetPositions } from './markdown-tree.js';
import { transformInline } from './transform-inline.js';
import { canonicalPanelKind, panelSyntaxHandling } from './syntax-policy.js';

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

function parseChildren(body: string, parse: ParseMarkdown): MarkdownNode[] {
  // ProseMirror forbids empty text nodes.  An empty compound item still needs
  // a legal block so its title/actions remain editable, but the paragraph must
  // have no text child rather than a synthetic `text('')` node.
  const children = parse(body);
  return children.length ? children : [{ type: 'paragraph', children: [] }];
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

export function replaceRootBlocks(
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

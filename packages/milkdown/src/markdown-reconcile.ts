import { sourceMarker } from './source-marker.js';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { nodeRange, type MarkdownNode } from './wysiwyg/markdown-tree.js';

// The editor may append one empty paragraph without a Markdown counterpart.
// Every other root must have a corresponding source node before local edits.
export function sourceRoots(document: ProseNode, tree: MarkdownNode) {
  const children = tree.children ?? [];
  if (document.childCount === children.length) return children;
  const tail = document.lastChild;
  if (document.childCount === children.length + 1 && tail?.type.name === 'paragraph' && !tail.content.size) {
    return children;
  }
  return undefined;
}

export function blockSeparator(prefix: string) {
  if (prefix.endsWith('\n\n')) return '';
  return prefix.endsWith('\n') ? '\n' : '\n\n';
}

function blockRanges(tree: MarkdownNode) {
  return (tree.children ?? []).flatMap((node) => {
    const range = nodeRange(node);
    return range ? [{ node, ...range }] : [];
  });
}

function blockText(node: MarkdownNode): string {
  return node.value ?? node.children?.map(blockText).join('') ?? '';
}

/** Definition source order is independent of its reference-ordered footer. */
function reconcileFootnoteDefinitions(
  raw: string,
  previous: string,
  next: string,
  matchesDocument: (markdown: string) => boolean,
  parse: (markdown: string) => MarkdownNode,
  canonicalize?: (markdown: string) => string | undefined,
) {
  const read = (source: string) => blockRanges(parse(source));
  const before = read(previous);
  const after = read(next);
  const isDefinition = (block: (typeof before)[number]) => block.node.type === 'footnoteDefinition';
  const label = (block: (typeof before)[number]) => String(block.node.label ?? block.node.identifier ?? '');
  const definitions = (source: string, blocks: typeof before) =>
    blocks.filter(isDefinition).map((block) => [label(block), source.slice(block.from, block.to)] as const);
  const oldDefinitions = definitions(previous, before);
  const newDefinitions = definitions(next, after);
  if (!oldDefinitions.length && !newDefinitions.length) return;
  const original = read(raw).filter(isDefinition);
  if (new Set(original.map(label)).size !== original.length) return;
  const old = new Map(oldDefinitions);
  const updated = new Map(newDefinitions);
  const namespace = `<!--milkdown-footnote-${sourceMarker()}:`;
  const owners = original.map((block, index) => ({
    ...block,
    label: label(block),
    marker: `${namespace}${index}-->`,
  }));
  let masked = raw;
  for (const owner of [...owners].sort((a, b) => b.from - a.from)) {
    masked = `${masked.slice(0, owner.from)}${owner.marker}${masked.slice(owner.to)}`;
  }
  const materialize = (body: string) => {
    const retained = new Set<string>();
    for (const owner of owners) {
      if (!body.includes(owner.marker)) continue;
      const definition = updated.get(owner.label);
      const replacement =
        definition !== undefined && old.get(owner.label) === definition ? raw.slice(owner.from, owner.to) : definition;
      body = body.replace(owner.marker, () => replacement ?? '');
      retained.add(owner.label);
    }
    for (const [key, definition] of newDefinitions) {
      if (retained.has(key)) continue;
      body += `${blockSeparator(body)}${definition}\n`;
    }
    return body;
  };
  const body = (source: string, blocks: typeof before) =>
    `${blocks
      .filter((block) => !isDefinition(block))
      .map((block) => source.slice(block.from, block.to))
      .join('\n\n')}\n`;
  let accepted: string | undefined;
  const reconciled = reconcileSerializedMarkdown(
    masked,
    body(previous, before),
    body(next, after),
    (body) => {
      const candidate = materialize(body);
      if (!matchesDocument(candidate)) return false;
      accepted = candidate;
      return true;
    },
    parse,
    canonicalize,
  );
  const candidate = materialize(reconciled);
  return candidate === accepted || matchesDocument(candidate) ? candidate : undefined;
}

/**
 * Retain untouched source formatting only when the proposed edit parses to
 * the actual editor document. Serialization can reorder footnotes or normalize
 * list markers, so neither a unique substring nor its ordinal proves identity.
 */
export function reconcileSerializedMarkdown(
  raw: string,
  previous: string,
  next: string,
  matchesDocument: (markdown: string) => boolean,
  parse?: (markdown: string) => MarkdownNode,
  canonicalize?: (markdown: string) => string | undefined,
): string {
  if (previous === next) return raw;
  if (raw === previous) return next;

  let from = 0;
  const sharedLength = Math.min(previous.length, next.length);
  while (from < sharedLength && previous[from] === next[from]) from += 1;
  let suffix = 0;
  while (
    suffix < previous.length - from &&
    suffix < next.length - from &&
    previous[previous.length - suffix - 1] === next[next.length - suffix - 1]
  ) {
    suffix += 1;
  }

  const previousTo = previous.length - suffix;
  const changedBefore = previous.slice(from, previousTo);
  const changedAfter = next.slice(from, next.length - suffix);
  const touchesFootnotes = changedBefore.includes('[^') || changedAfter.includes('[^');
  // Footers are rendered in reference order, independently of their source
  // positions. Establish that ownership before searching body-text neighbors;
  // otherwise a footer edit repeatedly validates impossible whole-document splices.
  const hasDefinitions = /(?:^|\n)\[\^[^\]\n]+\]:/.test(previous) || /(?:^|\n)\[\^[^\]\n]+\]:/.test(next);
  if (parse && (touchesFootnotes || hasDefinitions)) {
    const footnotes = reconcileFootnoteDefinitions(raw, previous, next, matchesDocument, parse, canonicalize);
    if (footnotes !== undefined) return footnotes;
  }
  const tried = new Set<string>();
  const propose = (index: number, length: number, replacement: string) => {
    const candidate = `${raw.slice(0, index)}${replacement}${raw.slice(index + length)}`;
    if (tried.has(candidate)) return undefined;
    tried.add(candidate);
    return matchesDocument(candidate) ? candidate : undefined;
  };

  for (const contextLength of [128, 96, 64, 48, 32, 24, 16, 8, 4, 2, 1]) {
    const left = previous.slice(Math.max(0, from - contextLength), from);
    const right = previous.slice(previousTo, previousTo + contextLength);
    // Reordered footnotes can put different source blocks on either side
    // of an edit. A single unique neighbor still gives a candidate to validate.
    for (const [prefix, suffix] of [
      [left, right],
      [left, ''],
      ['', right],
    ]) {
      if (!prefix && !suffix) continue;
      const needle = `${prefix}${changedBefore}${suffix}`;
      const index = raw.indexOf(needle);
      if (index < 0 || raw.indexOf(needle, index + 1) >= 0) continue;
      const candidate = propose(index + prefix.length, changedBefore.length, changedAfter);
      if (candidate !== undefined) return candidate;
    }
  }

  if (changedBefore) {
    // This proposal preserves e.g. `*` list markers for repeated list items.
    // A reordered definition can invalidate the ordinal; validation below
    // rejects that edit instead of silently modifying the wrong source block.
    let occurrence = 0;
    let cursor = 0;
    while (cursor < from) {
      const found = previous.indexOf(changedBefore, cursor);
      if (found < 0 || found >= from) break;
      occurrence += 1;
      cursor = found + changedBefore.length;
    }
    let rawIndex = -1;
    cursor = 0;
    for (let index = 0; index <= occurrence; index += 1) {
      rawIndex = raw.indexOf(changedBefore, cursor);
      if (rawIndex < 0) break;
      cursor = rawIndex + changedBefore.length;
    }
    if (rawIndex >= 0) {
      const candidate = propose(rawIndex, changedBefore.length, changedAfter);
      if (candidate !== undefined) return candidate;
      // remark 在 # 前会额外转义反斜杠。移除图片指令时也尝试保留原文的反斜杠，仍须整篇回读一致。
      if (changedBefore.startsWith('\\#') && previous[from - 1] === '\\') {
        const preserved = propose(rawIndex + 1, changedBefore.length - 1, changedAfter);
        if (preserved !== undefined) return preserved;
      }
    }
  }
  // Formatting or deletion can change a contiguous span of complete blocks.
  // Match the span through the document parser, then validate the full splice.
  if (parse && canonicalize) {
    const previousBlocks = blockRanges(parse(previous));
    const index = previousBlocks.findIndex((block) => block.from <= from && from <= block.to);
    const endIndex = previousBlocks.findIndex((block) => block.from <= previousTo && previousTo <= block.to);
    const first = previousBlocks[index];
    const last = previousBlocks[endIndex];
    const before = first && last && endIndex >= index ? { ...first, to: last.to } : undefined;
    if (before) {
      const original = canonicalize(previous.slice(before.from, before.to));
      if (original !== undefined) {
        const rawBlocks = blockRanges(parse(raw));
        const spans = rawBlocks.flatMap((block, start) => {
          const end = rawBlocks[start + endIndex - index];
          return end ? [{ ...block, to: end.to }] : [];
        });
        // Text is only a search hint; mark/attribute equality and the complete
        // document still decide whether a proposed source replacement is valid.
        const text = blockText(before.node);
        const candidates = new Set([
          ...spans.filter((block) => block.node.type === before.node.type && blockText(block.node) === text),
          ...spans,
        ]);
        const replacement = next.slice(before.from, before.to + next.length - previous.length);
        for (const block of candidates) {
          if (block.node.type !== before.node.type || canonicalize(raw.slice(block.from, block.to)) !== original)
            continue;
          const candidate = propose(block.from, block.to - block.from, replacement);
          if (candidate !== undefined) return candidate;
        }
      }
    }
  }
  // Canonical serialization is safer than guessing an ambiguous source range.
  return next;
}

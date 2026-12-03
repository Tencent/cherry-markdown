import type { MarkdownNode } from './wysiwyg/transform.js';

function tableRanges(tree: MarkdownNode) {
  return (tree.children ?? []).flatMap((node) => {
    const from = node.position?.start?.offset;
    const to = node.position?.end?.offset;
    return node.type === 'table' && from !== undefined && to !== undefined ? [{ node, from, to }] : [];
  });
}

function tableContent(table: MarkdownNode) {
  return JSON.stringify(table, (key, value) => (key === 'position' ? undefined : value));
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
    for (const [prefix, suffix] of [[left, right], [left, ''], ['', right]]) {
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
    }
  }
  // Structural table edits also change the serializer's padding. Match the
  // original table by parsed content, then validate the whole-document splice.
  if (parse && previous.slice(previous.lastIndexOf('\n', from - 1) + 1).trimStart().startsWith('|')) {
    const before = tableRanges(parse(previous)).find((table) => table.from <= from && previousTo <= table.to);
    const after = tableRanges(parse(next)).find((table) => table.from <= from && next.length - suffix <= table.to);
    if (before && after) {
      const original = tableContent(before.node);
      for (const table of tableRanges(parse(raw))) {
        if (tableContent(table.node) !== original) continue;
        const candidate = propose(table.from, table.to - table.from, next.slice(after.from, after.to));
        if (candidate !== undefined) return candidate;
      }
    }
  }
  // Canonical serialization is safer than guessing an ambiguous source range.
  return next;
}

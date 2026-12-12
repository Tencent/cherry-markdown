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

export interface ParseMarkdownOptions {
  supplementalDefinitions?: boolean;
  /** Fragments keep definition positions; only the whole document builds a footer. */
  fragment?: boolean;
  /** Fenced languages promoted from ordinary code into live visual blocks. */
  sourceBlockTypes?: readonly string[];
}

export type ParseMarkdown = (source: string, options?: ParseMarkdownOptions) => MarkdownNode[];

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

export function nodeRange(node: MarkdownNode) {
  const from = node.position?.start?.offset;
  const to = node.position?.end?.offset;
  return typeof from === 'number' && typeof to === 'number' ? { from, to } : null;
}
/** Document and live definition updates share the same reference grammar. */
export function readLinkDefinitions(source: string, excluded: (offset: number) => boolean = () => false) {
  const definitions = new Map<string, { url: string; title?: string }>();
  for (const match of source.matchAll(/^\[(?!\^)([^\]\n]+)\]:\s*(\S+)(?:\s+["'(](.*?)["')])?\s*$/gm)) {
    if (excluded(match.index)) continue;
    const rawUrl = match[2] ?? '';
    definitions.set(String(match[1]).toLowerCase(), {
      url: rawUrl.startsWith('<') && rawUrl.endsWith('>') ? rawUrl.slice(1, -1) : rawUrl,
      title: match[3],
    });
  }
  return definitions;
}

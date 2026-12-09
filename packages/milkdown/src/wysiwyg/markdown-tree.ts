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

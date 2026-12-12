import type { MarkdownNode } from './markdown-tree.js';
import { compareFootnoteLabels } from './footnote-context.js';

/**
 * Capture document order before native blocks become opaque. Recursive
 * fragments receive definition context through the same GFM tokenizer, so
 * escaped/undefined references stay literal instead of being scanned again.
 */
export function readFootnoteNumbers(tree: MarkdownNode) {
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

export function normalizeFootnoteReferences(tree: MarkdownNode, numbers: ReadonlyMap<string, number>) {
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
export function relocateFootnoteDefinitions(tree: MarkdownNode, numbers: ReadonlyMap<string, number>) {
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
  definitions.sort((left, right) =>
    compareFootnoteLabels(
      String(left.label ?? left.identifier ?? ''),
      String(right.label ?? right.identifier ?? ''),
      numbers,
    ),
  );
  tree.children = [...body, ...definitions];
}

import type { MarkdownNode, ParseMarkdown, ParseMarkdownOptions } from './markdown-tree.js';
import { replaceRootBlocks } from './transform-blocks.js';
import { transformInline, normalizeSoftBreaks } from './transform-inline.js';
import {
  readFootnoteNumbers,
  normalizeFootnoteReferences,
  relocateFootnoteDefinitions,
} from './transform-footnotes.js';
export type { MarkdownNode, ParseMarkdown } from './markdown-tree.js';
export { offsetPositions } from './markdown-tree.js';
export { findCherryInlineMatches } from './transform-inline.js';

/** VFile context for recursive fragments in the same remark pipeline. */
export const CHERRY_FRAGMENT_CONTEXT = 'cherryMilkdownFragment';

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

import { $remark } from '@milkdown/kit/utils';
import { CHERRY_FRAGMENT_CONTEXT, type MarkdownNode } from './wysiwyg/transform.js';

/** Recent document trees, captured at the end of the existing parser pipeline. */
export function createMarkdownSourceCache() {
  const trees = new Map<string, MarkdownNode>();
  const plugin = $remark(
    'cherryMilkdownSourceTrees',
    () =>
      function rememberSourceTree() {
        return (tree, file) => {
          if (file.data[CHERRY_FRAGMENT_CONTEXT]) return;
          const source = String(file.value);
          // Small normalization fragments must not evict the document snapshots.
          if (source.length < 1024 || source.length > 131_072) return;
          trees.delete(source);
          trees.set(source, tree as MarkdownNode);
          if (trees.size > 4) trees.delete(trees.keys().next().value!);
        };
      },
  );
  return { plugin, get: (source: string) => trees.get(source), clear: () => trees.clear() };
}

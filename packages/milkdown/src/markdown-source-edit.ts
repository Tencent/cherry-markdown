import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import type { MarkdownNode } from './wysiwyg/transform.js';

const sourceTypes: Readonly<Record<string, string>> = {
  cherry_frontmatter: 'cherryFrontmatter',
  cherry_comment_definition: 'cherryCommentDefinition',
  cherry_diagram: 'cherryDiagram',
  cherry_native_block: 'cherryNativeBlock',
  cherry_html_block: 'cherryHtmlBlock',
  cherry_html_inline: 'cherryHtmlInline',
  cherry_media: 'cherryMedia',
};

interface SourceEdit {
  before: ProseNode;
  next: ProseNode;
  path: number[];
  isolated: boolean;
}

/** One source owner; other model changes need proof that serialized source is unchanged. */
function findSourceEdit(before: ProseNode, next: ProseNode): SourceEdit | undefined {
  let edit: SourceEdit | undefined;
  let valid = true;
  let isolated = true;
  const visit = (oldNode: ProseNode, newNode: ProseNode, path: number[]) => {
    if (!valid || oldNode.eq(newNode)) return;
    if (sourceTypes[oldNode.type.name] && oldNode.isAtom && oldNode.type === newNode.type) {
      const sameMarks =
        oldNode.marks.length === newNode.marks.length &&
        oldNode.marks.every((mark, index) => mark.eq(newNode.marks[index]!));
      const sameOtherAttrs = Object.keys(oldNode.attrs).every(
        (key) => key === 'source' || key === 'value' || oldNode.attrs[key] === newNode.attrs[key],
      );
      if (
        edit ||
        !sameMarks ||
        !sameOtherAttrs ||
        typeof oldNode.attrs.source !== 'string' ||
        typeof newNode.attrs.source !== 'string' ||
        oldNode.attrs.source === newNode.attrs.source
      ) {
        valid = false;
        return;
      }
      edit = { before: oldNode, next: newNode, path, isolated: true };
      return;
    }
    if (!oldNode.sameMarkup(newNode) || oldNode.childCount !== newNode.childCount || oldNode.isLeaf) {
      isolated = false;
      return;
    }
    for (let index = 0; index < oldNode.childCount; index += 1) {
      visit(oldNode.child(index), newNode.child(index), [...path, index]);
    }
  };
  visit(before, next, []);
  return valid && edit ? { ...edit, isolated } : undefined;
}

function sourceRange(raw: string, document: ProseNode, tree: MarkdownNode, edit: SourceEdit) {
  const children = tree.children ?? [];
  const tail = document.lastChild;
  const extraTail =
    document.childCount === children.length + 1 && tail?.type.name === 'paragraph' && tail.content.size === 0;
  if (document.childCount !== children.length && !extraTail) return;
  const rootIndex = edit.path[0]!;
  const root = children[rootIndex];
  if (!root) return;
  const expected = sourceTypes[edit.before.type.name];
  const pathKey = edit.path.join('/');
  let count = 0;
  let ordinal = -1;
  const visitDocument = (node: ProseNode, path: number[]) => {
    if (node.type === edit.before.type) {
      if (path.join('/') === pathKey) ordinal = count;
      count += 1;
      return;
    }
    for (let index = 0; index < node.childCount; index += 1) {
      visitDocument(node.child(index), [...path, index]);
    }
  };
  visitDocument(document.child(rootIndex), [rootIndex]);
  const sources: MarkdownNode[] = [];
  const visitTree = (node: MarkdownNode) => {
    if (node.type === expected) sources.push(node);
    else node.children?.forEach(visitTree);
  };
  visitTree(root);
  if (ordinal < 0 || sources.length !== count) return;
  const node = sources[ordinal];
  const from = node?.position?.start?.offset;
  const to = node?.position?.end?.offset;
  const rootFrom = root.position?.start?.offset;
  const rootTo = root.position?.end?.offset;
  if (
    from === undefined ||
    to === undefined ||
    rootFrom === undefined ||
    rootTo === undefined ||
    from < rootFrom ||
    to > rootTo ||
    node?.source !== edit.before.attrs.source ||
    raw.slice(from, to) !== edit.before.attrs.source
  )
    return;
  return { from, to };
}

/** One proven source owner, retained while its Markdown draft is incomplete. */
export function createSourceEditReconciler() {
  let range: { path: string; from: number; to: number } | undefined;
  const reset = () => {
    range = undefined;
  };
  return {
    reset,
    reconcile(
      raw: string,
      before: ProseNode,
      next: ProseNode,
      readTree: () => MarkdownNode,
      serialized: { before: string; next: string },
    ) {
      const reject = () => {
        reset();
        return undefined;
      };
      if (before.eq(next)) return raw;
      const edit = findSourceEdit(before, next);
      if (!edit) return reject();
      const path = edit.path.join('/');
      if (range?.path !== path || raw.slice(range.from, range.to) !== edit.before.attrs.source) {
        let bounds: ReturnType<typeof sourceRange>;
        try {
          bounds = sourceRange(raw, before, readTree(), edit);
        } catch {
          return reject();
        }
        if (!bounds) return reject();
        range = { path, ...bounds };
      }
      const { source } = edit.next.attrs;
      const markdown = raw.slice(0, range.from) + source + raw.slice(range.to);
      if (!edit.isolated) {
        // Resolved URLs are derived model data. A single proven source-owner
        // replacement must still explain the complete serialized difference.
        const original = String(edit.before.attrs.source);
        let index = original ? serialized.before.indexOf(original) : -1;
        let matches = false;
        while (index >= 0) {
          if (
            serialized.before.slice(0, index) + source + serialized.before.slice(index + original.length) ===
            serialized.next
          ) {
            matches = true;
            break;
          }
          index = serialized.before.indexOf(original, index + 1);
        }
        if (!matches) return reject();
      }
      range = { ...range, to: range.from + source.length };
      return markdown;
    },
  };
}

import { Fragment, type Node as ProseNode } from '@milkdown/kit/prose/model';
import type { MarkdownNode } from './wysiwyg/transform.js';
import { tableChartControlText } from './wysiwyg/table-chart.js';
import { reconcileSerializedMarkdown } from './markdown-reconcile.js';

const rootTypes = new Map<string, string>([
  ['paragraph', 'paragraph'],
  ['heading', 'heading'],
  ['code_block', 'code'],
  ['table', 'table'],
  ['cherry_detail', 'cherryDetail'],
  ['cherry_labelled_math', 'cherryLabelledMath'],
]);

interface Binding {
  raw: string;
  index: number;
  from: number;
  to: number;
  block?: ProseNode;
  preceding?: { source: string; node: ProseNode };
}

/** The complete block and blank boundaries must belong to the same source range. */
function separatedBlock(source: string, from: number, to: number) {
  const lineStart = source.lastIndexOf('\n', from - 1) + 1;
  if (lineStart !== from) return false;
  if (lineStart) {
    const previous = source.lastIndexOf('\n', lineStart - 2) + 1;
    if (source.slice(previous, lineStart - 1).trim()) return false;
  }
  const end = source.indexOf('\n', to);
  if (end < 0) return !source.slice(to).trim();
  if (source.slice(to, end).trim()) return false;
  const next = source.indexOf('\n', end + 1);
  return !source.slice(end + 1, next < 0 ? source.length : next).trim();
}

function independentBlock(block: ProseNode) {
  if (block.type.name === 'code_block') return true;
  const firstCell = block.type.name === 'table' ? block.firstChild?.firstChild : undefined;
  const literal = firstCell && tableChartControlText(firstCell) !== undefined ? firstCell : undefined;
  let independent = true;
  block.descendants((node) => {
    if (node === literal) return false;
    // Bracket text can resolve through definitions elsewhere in the document.
    // Chart control cells own literal data; other cells retain full validation.
    if (node.isText && node.text?.includes('[')) independent = false;
  });
  return independent;
}

/** Reuse one proven block range; uncertain edits retain whole-document validation. */
export function createMarkdownValidationScope() {
  let binding: Binding | undefined;
  const reset = () => {
    binding = undefined;
  };
  return {
    reset,
    prepare(
      raw: string,
      before: ProseNode,
      next: ProseNode,
      readTree: () => MarkdownNode,
      parse: (source: string) => ProseNode | null,
    ) {
      const reject = () => {
        reset();
        return undefined;
      };
      if (!before.sameMarkup(next)) return reject();
      const inserting = next.childCount === before.childCount + 1;
      if (!inserting && before.childCount !== next.childCount) return reject();
      let index = 0;
      while (index < before.childCount && before.child(index).eq(next.child(index))) index += 1;
      if (index === next.childCount) return reject();
      if (inserting && index === before.childCount) return reject();
      const block = next.child(index);
      if (!rootTypes.has(block.type.name) || (!inserting && before.child(index).type !== block.type)) return reject();
      for (let position = index + (inserting ? 0 : 1); position < before.childCount; position += 1) {
        if (!before.child(position).eq(next.child(position + (inserting ? 1 : 0)))) return reject();
      }
      // The footer plugin inserts typed body content before unchanged definitions
      // and retains the editor-only landing paragraph after them.
      if (inserting && (before.child(index)?.type.name !== 'footnote_definition' ||
        Array.from({ length: before.childCount - index }, (_, offset) => before.child(index + offset)).some(
          (node, offset) => node.type.name !== 'footnote_definition' &&
            !(index + offset === before.childCount - 1 && node.type.name === 'paragraph' && !node.content.size),
        ))) return reject();
      if (!independentBlock(block)) return reject();
      let definitions: ProseNode[] | undefined;
      const matchesBlock = (source: string, target: ProseNode | undefined, preceding?: Binding['preceding']) => {
        try {
          // A second block proves that an unfinished fence/comment cannot
          // consume the untouched suffix outside this range.
          const boundary = 'milkdown-validation-boundary';
          const prove = (context: ProseNode[]) => {
            const prefix = context.map((node) => String(node.attrs.source)).join('\n\n');
            const nodes = [...context, ...(preceding ? [preceding.node] : [])];
            // A synthetic empty tail has no Markdown node until input starts.
            if (target) nodes.push(target);
            const parsed = parse(`${prefix ? `${prefix}\n\n` : ''}${preceding?.source ?? ''}${source}\n\n${boundary}`);
            const tail = parsed?.lastChild;
            return (
              parsed?.childCount === nodes.length + 1 &&
              nodes.every((node, position) => parsed.child(position).eq(node)) &&
              tail?.type.name === 'paragraph' &&
              tail.childCount === 1 &&
              tail.firstChild?.isText === true &&
              tail.firstChild.text === boundary
            );
          };
          if (prove([])) return true;
          // Immutable siblings also prove that reference definitions did not
          // change. Reuse their exact nodes and source for an isolated label.
          definitions ??= Array.from({ length: before.childCount }, (_, position) => before.child(position)).filter(
            (node) => node.type.name === 'cherry_comment_definition',
          );
          return Boolean(definitions.length && prove(definitions));
        } catch {
          return false;
        }
      };
      if (binding?.raw !== raw || binding.index !== index || !binding.block?.eq(before.child(index))) {
        try {
          const children = readTree().children ?? [];
          const tail = before.lastChild;
          const extraTail =
            before.childCount === children.length + 1 && tail?.type.name === 'paragraph' && !tail.content.size;
          if (before.childCount !== children.length && !extraTail) return reject();
          const owner = children[index];
          if (inserting || (!owner && extraTail && index === before.childCount - 1 && block.type.name === 'paragraph')) {
            // The editable tail is a real model node with an empty source range.
            // Parse it with the final source block so unfinished syntax cannot
            // absorb the new text. All other roots remain immutable.
            const last = children.reduce((found, node, position) =>
              (node.position?.end?.offset ?? -1) > (children[found]?.position?.end?.offset ?? -1) ? position : found, -1);
            const context = children[last];
            const start = context?.position?.start?.offset;
            const end = context?.position?.end?.offset;
            const node = last >= 0 ? before.child(last) : undefined;
            if (start === undefined || end === undefined || raw.slice(end).trim() || !node || !independentBlock(node))
              return reject();
            const preceding = { source: raw.slice(start), node };
            if (!matchesBlock('', undefined, preceding)) return reject();
            binding = { raw, index, from: raw.length, to: raw.length, block: inserting ? undefined : before.child(index), preceding };
          } else {
            const from = owner?.position?.start?.offset;
            const to = owner?.position?.end?.offset;
            if (
              owner?.type !== rootTypes.get(block.type.name) ||
              from === undefined ||
              to === undefined ||
              !separatedBlock(raw, from, to) ||
              !matchesBlock(raw.slice(from, to), before.child(index))
            )
              return reject();
            binding = { raw, index, from, to, block: before.child(index) };
          }
        } catch {
          return reject();
        }
      }
      const { from, to, preceding } = binding;
      const prefix = raw.slice(0, from);
      const suffix = raw.slice(to);
      let accepted: Binding | undefined;
      const matches = (candidate: string): true | undefined => {
        if (accepted?.raw === candidate) return true;
        if (
          candidate.length < prefix.length + suffix.length ||
          !candidate.startsWith(prefix) ||
          !candidate.endsWith(suffix)
        )
          return;
        const end = candidate.length - suffix.length;
        if ((!preceding && !separatedBlock(candidate, from, end)) || !matchesBlock(candidate.slice(from, end), block, preceding)) return;
        accepted = { raw: candidate, index, from, to: end, block, preceding };
        return true;
      };
      return {
        matches,
        commit(markdown: string) {
          binding = accepted?.raw === markdown ? accepted : undefined;
        },
        reconcile(previous: string, serialized: string, serialize: (doc: ProseNode) => string) {
          // Immutable siblings prove that definition metadata did not change.
          // Reuse the existing splice search without reparsing unrelated roots.
          const proposed = reconcileSerializedMarkdown(
            raw,
            previous,
            serialized,
            (candidate) => matches(candidate) === true,
          );
          let candidate = proposed;
          if (!matches(candidate)) {
            const separator = preceding ? (prefix.endsWith('\n\n') ? '' : prefix.endsWith('\n') ? '\n' : '\n\n') : '';
            const replacement = serialize(next.copy(Fragment.from(block)));
            candidate = prefix + separator + (preceding ? replacement : replacement.trimEnd()) + suffix;
          }
          if (!matches(candidate)) return;
          binding = accepted;
          return candidate;
        },
      };
    },
  };
}

import type { Ctx } from '@milkdown/kit/ctx';
import { parserCtx, serializerCtx } from '@milkdown/kit/core';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { ReplaceStep } from '@milkdown/kit/prose/transform';
import { Plugin, type EditorState, type Transaction } from '@milkdown/kit/prose/state';
import { imageSchema, linkSchema } from '@milkdown/kit/preset/commonmark';
import { $prose } from '@milkdown/kit/utils';
import { createDocumentUpdate, EXTERNAL_MARKDOWN_UPDATE, withEditableTail } from '../document-update.js';
import { readLinkDefinitions } from './markdown-tree.js';

/** Keep reference identity in the model; URLs are derived, never its source. */
export function configureReferenceSchemas(ctx: Ctx) {
  ctx.update(linkSchema.key, (getSchema) => (schemaCtx) => {
    const schema = getSchema(schemaCtx);
    return {
      ...schema,
      attrs: { ...schema.attrs, reference: { default: '', validate: 'string' } },
      parseMarkdown: {
        ...schema.parseMarkdown,
        runner(state, node, type) {
          state.openMark(type, { href: node.url, title: node.title ?? null, reference: String(node.identifier ?? '') });
          state.next(node.children);
          state.closeMark(type);
        },
      },
      toMarkdown: {
        ...schema.toMarkdown,
        runner(state, mark, node) {
          if (!mark.attrs.reference) return schema.toMarkdown.runner(state, mark, node);
          state.withMark(mark, 'linkReference', undefined, {
            identifier: mark.attrs.reference,
            label: mark.attrs.reference,
            referenceType: 'full',
          });
        },
      },
    };
  });
  ctx.update(imageSchema.key, (getSchema) => (schemaCtx) => {
    const schema = getSchema(schemaCtx);
    return {
      ...schema,
      attrs: { ...schema.attrs, reference: { default: '', validate: 'string' } },
      parseMarkdown: {
        ...schema.parseMarkdown,
        runner(state, node, type) {
          state.addNode(type, {
            src: node.url,
            alt: node.alt ?? '',
            title: node.title ?? '',
            reference: String(node.identifier ?? ''),
          });
        },
      },
      toMarkdown: {
        ...schema.toMarkdown,
        runner(state, node) {
          if (!node.attrs.reference) return schema.toMarkdown.runner(state, node);
          state.addNode('imageReference', undefined, undefined, {
            identifier: node.attrs.reference,
            label: node.attrs.reference,
            referenceType: 'full',
            alt: node.attrs.alt,
          });
        },
      },
    };
  });
}

function definitions(doc: ProseNode) {
  const sources: string[] = [];
  doc.forEach((node) => {
    if (node.type.name === 'cherry_comment_definition') sources.push(String(node.attrs.source));
  });
  return { sources, values: readLinkDefinitions(sources.join('\n\n')) };
}

// Non-inclusive links end at the caret. Only carry a mark through typing
// that replaces text within one link, until the selection moves.
function preserveLinkLabel(edit: Transaction, before: EditorState, state: EditorState) {
  const [step] = edit.steps;
  if (!edit.isGeneric || edit.steps.length !== 1 || !(step instanceof ReplaceStep)) return;
  const { from, to, slice } = step;
  const text = slice.content.firstChild;
  if (slice.content.childCount !== 1 || !text?.isText) return;
  const link = state.schema.marks.link;
  const end = from + slice.size;
  if (from === to) {
    const stored = link.isInSet(before.storedMarks ?? []);
    if (stored?.isInSet(text.marks) && state.selection.from === end) return state.tr.addStoredMark(stored);
    return;
  }
  if (link.isInSet(text.marks) || !before.doc.resolve(from).sameParent(before.doc.resolve(to))) return;
  const removed = before.doc.slice(from, to).content;
  const mark = link.isInSet(removed.firstChild?.marks ?? []);
  if (!mark || !removed.content.every((node) => node.isText && mark.isInSet(node.marks))) return;
  const tr = state.tr.addMark(from, end, mark);
  return state.selection.empty && state.selection.from === end ? tr.addStoredMark(mark) : tr;
}

/** Derived URL changes join the defining edit's native history transaction. */
export const cherryReferences = $prose(
  (ctx) =>
    new Plugin({
      appendTransaction(transactions, before, state) {
        if (!transactions.some((transaction) => transaction.docChanged)) return;
        // External values already passed through the complete document parser.
        if (transactions.some((transaction) => transaction.getMeta(EXTERNAL_MARKDOWN_UPDATE))) return;
        if (transactions.length === 1) {
          const replacement = preserveLinkLabel(transactions[0], before, state);
          if (replacement) return replacement;
        }
        const old = definitions(before.doc);
        const next = definitions(state.doc);
        if (
          old.sources.length === next.sources.length &&
          old.sources.every((source, index) => source === next.sources[index])
        )
          return;
        if ([...old.values.keys()].some((label) => !next.values.has(label))) {
          // Preserve an unfinished native draft. A removed/renamed definition is
          // structural: let the same parser resolve its now-literal references.
          const draft =
            next.sources.length === old.sources.length &&
            next.sources.some((source, index) => source !== old.sources[index] && !readLinkDefinitions(source).size);
          if (draft) return;
          const parsed = ctx.get(parserCtx)(ctx.get(serializerCtx)(state.doc));
          if (!parsed) return;
          const update = createDocumentUpdate(state.doc, withEditableTail(parsed));
          if (!update.steps.length) return;
          const transaction = state.tr;
          update.steps.forEach((step) => transaction.step(step));
          return transaction;
        }
        const transaction = state.tr;
        state.doc.descendants((node, position) => {
          if (node.type.name === 'image' && node.attrs.reference) {
            const value = next.values.get(String(node.attrs.reference).toLowerCase());
            if (value && (node.attrs.src !== value.url || node.attrs.title !== (value.title ?? ''))) {
              transaction.setNodeMarkup(position, undefined, {
                ...node.attrs,
                src: value.url,
                title: value.title ?? '',
              });
            }
          }
          for (const mark of node.isText ? node.marks : []) {
            if (mark.type.name !== 'link' || !mark.attrs.reference) continue;
            const value = next.values.get(String(mark.attrs.reference).toLowerCase());
            if (value && (mark.attrs.href !== value.url || mark.attrs.title !== (value.title ?? null))) {
              transaction.removeMark(position, position + node.nodeSize, mark);
              transaction.addMark(
                position,
                position + node.nodeSize,
                mark.type.create({ ...mark.attrs, href: value.url, title: value.title ?? null }),
              );
            }
          }
        });
        return transaction.docChanged ? transaction : undefined;
      },
    }),
);

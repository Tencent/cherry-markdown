import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { footnoteDefinitionSchema } from '@milkdown/kit/preset/gfm';
import { Plugin, type EditorState } from '@milkdown/kit/prose/state';
import { StepMap } from '@milkdown/kit/prose/transform';
import { Decoration, DecorationSet, type EditorView, type NodeView } from '@milkdown/kit/prose/view';
import { $prose, $view } from '@milkdown/kit/utils';
import {
  FOOTNOTE_CONTEXT_CHANGE,
  footnoteOrder,
  readFootnoteContext,
  type FootnoteContext,
} from '../footnote-context.js';

function syncReference(reference: HTMLAnchorElement, label: string, context: FootnoteContext) {
  const number = context.numbers.get(label);
  reference.title = label;
  if (number) {
    reference.href = `#fnref:${number}`;
    reference.id = `fn:${number}`;
    reference.textContent = `[${number}]`;
  } else {
    reference.removeAttribute('href');
    reference.removeAttribute('id');
    reference.textContent = `[^${label}]`;
  }
}

class CherryFootnoteDefinitionView implements NodeView {
  readonly dom: HTMLElement;
  readonly contentDOM: HTMLElement;
  private node: ProseNode;
  private readonly reference: HTMLAnchorElement;

  constructor(
    node: ProseNode,
    private readonly view: EditorView,
  ) {
    this.node = node;
    this.dom = document.createElement('div');
    this.dom.className = 'footnote cherry-footnote-definition';
    this.dom.dataset.type = 'footnote_definition';
    const item = document.createElement('div');
    item.className = 'one-footnote';
    this.reference = document.createElement('a');
    this.reference.className = 'footnote-ref';
    this.reference.contentEditable = 'false';
    this.contentDOM = document.createElement('div');
    this.contentDOM.className = 'cherry-footnote-definition__content';
    item.append(this.reference, this.contentDOM);
    this.dom.append(item);
    this.sync();
  }

  update(node: ProseNode) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.sync();
    return true;
  }

  stopEvent(event: Event) {
    return event.target === this.reference;
  }

  private sync() {
    const label = String(this.node.attrs.label ?? '');
    this.dom.dataset.label = label;
    syncReference(this.reference, label, readFootnoteContext(this.view.state.doc));
  }
}

export const cherryFootnoteDefinitionView = $view(
  footnoteDefinitionSchema.node,
  () => (node, view) => new CherryFootnoteDefinitionView(node, view),
);

export const cherryFootnotes = $prose(
  () =>
    new Plugin({
      appendTransaction: (transactions, _before, state) => {
        if (!transactions.some((transaction) => transaction.docChanged)) return;
        const entries: Array<{ node: ProseNode; position: number }> = [];
        state.doc.forEach((node, position) => entries.push({ node, position }));
        // The editable landing paragraph follows the footer. It is owned by
        // the existing trailing-node policy, not a gap at each source definition.
        const initialContext = readFootnoteContext(state.doc);
        const last = entries.at(-1);
        const tail = last?.node.type.name === 'paragraph' && !last.node.content.size ? last : undefined;
        const body = entries.filter((entry) => entry !== tail && entry.node.type.name !== 'footnote_definition');
        const definitions = entries.filter(({ node }) => node.type.name === 'footnote_definition');
        definitions.sort(
          (left, right) =>
            footnoteOrder(String(left.node.attrs.label), initialContext.numbers) -
            footnoteOrder(String(right.node.attrs.label), initialContext.numbers),
        );
        const ordered = [...body, ...definitions, ...(tail ? [tail] : [])];
        const reorder = ordered.some((entry, index) => entry.node !== entries[index]?.node);
        const lastBody = body.at(-1);
        const footer = lastBody ? lastBody.position + lastBody.node.nodeSize : 0;
        const transaction = state.tr;
        // Reference order is shared with initial parsing. Move only when the
        // footer is out of order; ordinary typing does not relocate nodes.
        for (const { node, position } of reorder ? definitions.reverse() : []) {
          const from = transaction.mapping.map(position);
          const selection = transaction.selection;
          const selected = selection.from >= from && selection.to <= from + node.nodeSize;
          transaction.delete(from, from + node.nodeSize);
          const target = transaction.mapping.map(footer, -1);
          transaction.insert(target, node);
          if (selected) {
            transaction.setSelection(
              selection
                .getBookmark()
                .map(StepMap.offset(target - from))
                .resolve(transaction.doc),
            );
          }
        }
        const context = reorder ? readFootnoteContext(transaction.doc) : initialContext;
        const references: Array<{ node: ProseNode; position: number }> = [];
        transaction.doc.descendants((node, position) => {
          if (node.type.name === 'cherry_footnote_reference') references.push({ node, position });
        });
        for (const { node, position } of references.reverse()) {
          const number = context.numbers.get(String(node.attrs.label));
          if (!number)
            transaction.replaceWith(
              position,
              position + node.nodeSize,
              state.schema.text(`[^${node.attrs.label}]`, node.marks),
            );
          else if (node.attrs.number !== number)
            transaction.setNodeMarkup(position, undefined, { ...node.attrs, number });
        }
        return transaction.docChanged ? transaction : undefined;
      },
      props: {
        decorations(state) {
          const context = readFootnoteContext(state.doc);
          const decorations: Decoration[] = [];
          state.doc.forEach((node, position) => {
            if (node.type.name !== 'footnote_definition' || context.numbers.has(String(node.attrs.label))) return;
            const end = position + node.nodeSize;
            if (state.selection.from < end && state.selection.to > position) return;
            decorations.push(Decoration.node(position, end, { class: 'cherry-footnote-definition--unused' }));
          });
          return DecorationSet.create(state.doc, decorations);
        },
      },
      view: (view) => {
        let signature = readFootnoteContext(view.state.doc).signature;
        const onClick = (event: MouseEvent) => {
          const target = event.target instanceof Element ? event.target.closest('a.footnote, a.footnote-ref') : null;
          if (!(target instanceof HTMLAnchorElement)) return;
          const hash = target.getAttribute('href');
          if (!hash || !/^#fn(?:ref)?:[1-9]\d*$/.test(hash)) return;
          const definition = view.dom.querySelector<HTMLElement>(`[id="${hash.slice(1)}"]`);
          if (!definition) return;
          event.preventDefault();
          event.stopPropagation();
          definition.scrollIntoView({ block: 'nearest' });
        };
        view.dom.addEventListener('click', onClick, true);
        return {
          update(view: EditorView, previous: EditorState) {
            if (previous.doc === view.state.doc) return;
            const context = readFootnoteContext(view.state.doc);
            if (signature === context.signature) return;
            signature = context.signature;
            view.dom.querySelectorAll<HTMLElement>('[data-type="footnote_definition"]').forEach((definition) => {
              const reference = definition.querySelector<HTMLAnchorElement>('a.footnote-ref');
              if (reference) syncReference(reference, definition.dataset.label ?? '', context);
            });
            view.dom.dispatchEvent(new Event(FOOTNOTE_CONTEXT_CHANGE));
          },
          destroy: () => view.dom.removeEventListener('click', onClick, true),
        };
      },
    }),
);

import { NodeSelection, Plugin, TextSelection } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import type { Node as ProseNode, ResolvedPos } from '@milkdown/kit/prose/model';
import { $prose } from '@milkdown/kit/utils';
import {
  activeElementFor,
  editorSelectionBackward,
  editorSelectionRange,
  preserveSelectionAnchor,
  selectionBelongsToEditableSurface,
} from './editor-dom.js';

/** Whole root blocks must not normalize outwards into neighboring text. */
export function nativeBlockSelection(doc: ProseNode, anchor: ResolvedPos, head: ResolvedPos) {
  if (anchor.parent !== doc || head.parent !== doc) return null;
  const from = Math.min(anchor.pos, head.pos);
  const to = Math.max(anchor.pos, head.pos);
  const node = doc.nodeAt(from);
  return node?.isBlock && node.nodeSize === to - from && NodeSelection.isSelectable(node)
    ? NodeSelection.create(doc, from)
    : null;
}

/** DOM parsing may already have snapped its positions across hidden siblings. */
export function nativeSelectionBetween(view: EditorView, anchor: ResolvedPos) {
  if (view.composing) return null;
  const range = editorSelectionRange(view.dom);
  if (!range || range.startContainer !== view.dom || range.endContainer !== view.dom) return null;
  const doc = anchor.doc;
  if (!doc.eq(view.state.doc)) return null;
  return nativeBlockSelection(
    doc,
    doc.resolve(view.posAtDOM(range.startContainer, range.startOffset)),
    doc.resolve(view.posAtDOM(range.endContainer, range.endOffset)),
  );
}

export function syncNativeTextSelection(view: EditorView): void {
  // Chrome can deliver commands or external writes before selectionchange.
  // Align the model with the visible range at each command boundary.
  // Owned source editors and cell selections retain their own handling.
  const current = view.state.selection;
  if (view.composing || activeElementFor(view.dom) !== view.dom) return;
  const range = editorSelectionRange(view.dom);
  if (!range || !selectionBelongsToEditableSurface(view.dom, range)) return;
  const from = view.posAtDOM(range.startContainer, range.startOffset);
  const to = view.posAtDOM(range.endContainer, range.endOffset);
  const block = nativeBlockSelection(view.state.doc, view.state.doc.resolve(from), view.state.doc.resolve(to));
  if (block) {
    if (!block.eq(current)) view.dispatch(view.state.tr.setSelection(block));
    return;
  }
  if (!(current instanceof TextSelection || current instanceof NodeSelection)) return;
  if (current instanceof NodeSelection) {
    if (from === current.from && to === current.to) return;
    // A native click can reach editable prose before selectionchange replaces
    // the old node selection. Only real text positions may replace that node.
    if (!view.state.doc.resolve(from).parent.inlineContent || !view.state.doc.resolve(to).parent.inlineContent) return;
  }
  const backward = editorSelectionBackward(view.dom);
  const selection = TextSelection.create(view.state.doc, backward ? to : from, backward ? from : to);
  if (!selection.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(selection));
}

function synchronizeCommand(view: EditorView) {
  const range = editorSelectionRange(view.dom);
  // A selection inside an owned readonly preview is native browser content,
  // not a ProseMirror range around its atom. Let browser commands retain it.
  if (range && !selectionBelongsToEditableSurface(view.dom, range)) return true;
  syncNativeTextSelection(view);
  // Continue to ProseMirror's existing command and clipboard handlers.
  return false;
}

// ProseMirror 1.44 writes node selections with collapse() followed by extend().
// Keep the fallback local to this view until ProseMirror handles empty ranges again.
function preserveNodeSelection(view: EditorView) {
  const selectionView = view as EditorView & { domSelection(): Selection | null };
  const readSelection = selectionView.domSelection;
  selectionView.domSelection = () => {
    const selection = readSelection.call(view);
    return selection && view.state.selection instanceof NodeSelection ? preserveSelectionAnchor(selection) : selection;
  };
  return {
    destroy() {
      selectionView.domSelection = readSelection;
    },
  };
}

export const cherryNativeSelection = $prose(
  () =>
    new Plugin({
      props: {
        handleDOMEvents: {
          keydown: synchronizeCommand,
          copy: synchronizeCommand,
          cut: synchronizeCommand,
        },
      },
      view: preserveNodeSelection,
    }),
);

import { NodeSelection, Plugin, TextSelection } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { $prose } from '@milkdown/kit/utils';
import {
  activeElementFor,
  editorSelectionBackward,
  editorSelectionRange,
  preserveSelectionAnchor,
  selectionBelongsToEditableSurface,
} from './editor-dom.js';

export function syncNativeTextSelection(view: EditorView): void {
  // Chrome can deliver commands or external writes before selectionchange.
  // Align the model with the visible range at each command boundary.
  // Owned source editors and cell selections retain their own handling.
  const current = view.state.selection;
  if (
    view.composing ||
    activeElementFor(view.dom) !== view.dom ||
    !(current instanceof TextSelection || current instanceof NodeSelection)
  )
    return;
  const range = editorSelectionRange(view.dom);
  if (!range || !selectionBelongsToEditableSurface(view.dom, range)) return;
  const from = view.posAtDOM(range.startContainer, range.startOffset);
  const to = view.posAtDOM(range.endContainer, range.endOffset);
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

import { NodeSelection, Plugin, TextSelection } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { $prose } from '@milkdown/kit/utils';
import { activeElementFor, editorSelectionBackward, editorSelectionRange, preserveSelectionAnchor } from './editor-dom.js';

export function syncNativeTextSelection(view: EditorView): void {
  // Chrome can deliver commands or external writes before selectionchange.
  // Align the model with the visible range at each command boundary.
  // Owned source editors and node/cell selections retain their own handling.
  if (view.composing || activeElementFor(view.dom) !== view.dom || !(view.state.selection instanceof TextSelection))
    return;
  const range = editorSelectionRange(view.dom);
  if (!range) return;
  const from = view.posAtDOM(range.startContainer, range.startOffset);
  const to = view.posAtDOM(range.endContainer, range.endOffset);
  const backward = editorSelectionBackward(view.dom);
  const selection = TextSelection.create(view.state.doc, backward ? to : from, backward ? from : to);
  if (!selection.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(selection));
}

function synchronizeClipboard(view: EditorView) {
  syncNativeTextSelection(view);
  // Continue to ProseMirror's existing clipboard serialization.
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
      props: { handleDOMEvents: { copy: synchronizeClipboard, cut: synchronizeClipboard } },
      view: preserveNodeSelection,
    }),
);

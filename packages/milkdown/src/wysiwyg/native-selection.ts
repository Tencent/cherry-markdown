import { Plugin, TextSelection } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { $prose } from '@milkdown/kit/utils';
import { activeElementFor, editorSelectionRange } from './editor-dom.js';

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
  const backward = view.dom.ownerDocument.getSelection()?.direction === 'backward';
  const selection = TextSelection.create(view.state.doc, backward ? to : from, backward ? from : to);
  if (!selection.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(selection));
}

function synchronizeClipboard(view: EditorView) {
  syncNativeTextSelection(view);
  // Continue to ProseMirror's existing clipboard serialization.
  return false;
}

export const cherryClipboardSelection = $prose(
  () => new Plugin({ props: { handleDOMEvents: { copy: synchronizeClipboard, cut: synchronizeClipboard } } }),
);

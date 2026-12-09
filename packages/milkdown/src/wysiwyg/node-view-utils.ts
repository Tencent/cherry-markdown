import { activeElementFor, selectEditorText } from './editor-dom.js';
import { NodeSelection } from '@milkdown/kit/prose/state';
import { closeHistory } from '@milkdown/kit/prose/history';
import type { EditorView } from '@milkdown/kit/prose/view';

interface NativeInputState {
  modelValue: string;
  committing: boolean;
}

const nativeInputs = new WeakMap<HTMLElement, NativeInputState>();
const nativeInputValue = (input: HTMLElement) =>
  input instanceof HTMLInputElement ? input.value : (input.textContent ?? '');

/** Own commits retain a native draft; changed model values always reach the input. */
export function syncNativeInputValue(input: HTMLElement, value: string) {
  const previous = nativeInputs.get(input);
  const changed = previous?.modelValue !== value;
  const state = previous ?? { modelValue: value, committing: false };
  state.modelValue = value;
  nativeInputs.set(input, state);
  if (state.committing || nativeInputValue(input) === value) return;
  if (!changed && activeElementFor(input) === input) return;
  if (input instanceof HTMLInputElement) input.value = value;
  else input.textContent = value;
}

export function isNativeInputCommit(input: HTMLElement) {
  return nativeInputs.get(input)?.committing ?? false;
}

export function commitNativeInput<T>(input: HTMLElement, commit: () => T): T {
  const state = nativeInputs.get(input) ?? {
    modelValue: nativeInputValue(input),
    committing: false,
  };
  nativeInputs.set(input, state);
  const previous = state.committing;
  state.committing = true;
  try {
    return commit();
  } finally {
    state.committing = previous;
  }
}

/** Native focus targets inside a renderer own their pointer and keyboard events. */
export function previewControlOwnsEvent(preview: HTMLElement, event: Event) {
  const path = event.composedPath();
  const boundary = path.indexOf(preview);
  return (
    boundary >= 0 &&
    path
      .slice(0, boundary)
      .some(
        (target) =>
          target instanceof Element &&
          (target.hasAttribute('tabindex') ||
            ('tabIndex' in target && typeof target.tabIndex === 'number' && target.tabIndex >= 0) ||
            (target instanceof HTMLElement && target.isContentEditable)),
      )
  );
}

/** A nested source editor must not retain another node's controls or selection. */
export function selectSourceOwner(view: EditorView, position: number | undefined) {
  if (position === undefined) return;
  if (view.state.selection instanceof NodeSelection && view.state.selection.from === position) return;
  view.dispatch(closeHistory(view.state.tr.setSelection(NodeSelection.create(view.state.doc, position))));
}

export function createNodeAction(
  label: string,
  title: string,
  action: () => void,
  readonly: boolean,
  signal: AbortSignal,
) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.title = title;
  button.setAttribute('aria-label', title);
  button.hidden = readonly;
  button.addEventListener('mousedown', (event) => event.preventDefault(), { signal });
  button.addEventListener('click', action, { signal });
  return button;
}

export function createEditableLabel(
  className: string,
  value: string,
  placeholder: string,
  readonly: boolean,
  commit: (draft: string) => void,
  historyBoundary: () => void,
  signal: AbortSignal,
) {
  const label = document.createElement('input');
  label.type = 'text';
  syncNativeInputValue(label, value);
  label.placeholder = placeholder;
  label.className = className;
  label.dataset.placeholder = placeholder;
  label.readOnly = readonly;
  label.spellcheck = false;
  // ProseMirror must not turn native input selection into a NodeSelection.
  label.addEventListener(
    'pointerdown',
    (event) => {
      event.stopImmediatePropagation();
      if (!readonly && event.button === 0) label.focus();
    },
    { signal },
  );
  label.addEventListener('mousedown', (event) => event.stopImmediatePropagation(), { signal });
  // Keep the native draft/caret while typing; model synchronization records
  // the canonical value, which is reflected when editing ends.
  label.addEventListener(
    'input',
    () => {
      commitNativeInput(label, () => commit(label.value));
    },
    { signal },
  );
  // Native title controls own a separate editing session. A following body
  // edit or node deletion must not be grouped with the last title keystroke.
  if (!readonly) {
    label.addEventListener('focus', historyBoundary, { signal });
    label.addEventListener(
      'blur',
      () => {
        // Input already committed the draft. Blur reflects the latest model;
        // replaying a stale draft here could overwrite an external update.
        label.value = nativeInputs.get(label)!.modelValue;
        historyBoundary();
      },
      { signal },
    );
  }
  label.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        label.blur();
      }
    },
    { signal },
  );
  return label;
}

export function readEditableSource(source: HTMLElement) {
  const text = source.textContent ?? '';
  const visualText = source.innerText ?? '';
  // Chromium may expose line breaks through either representation depending
  // on whether the edit produced text nodes, <br> elements, or block children.
  // Prefer the representation that retains explicit source line boundaries.
  if (text.includes('\n')) return text;
  if (visualText.includes('\n')) return visualText;
  return text || visualText;
}

export function selectEditableSource(event: KeyboardEvent) {
  if ((!event.metaKey && !event.ctrlKey) || event.altKey || event.isComposing) return;
  const selectAll = event.key.toLowerCase() === 'a';
  const boundary = event.key === 'Home' || event.key === 'End';
  if (!selectAll && !boundary) return;
  const source = event.currentTarget;
  if (!(source instanceof HTMLElement) || source.contentEditable !== 'true') return;
  event.preventDefault();
  event.stopPropagation();
  // Linux Chromium can move Ctrl+End out of a nested contenteditable and into
  // ProseMirror's trailing paragraph. This source surface owns its navigation,
  // just as it owns select-all; subsequent native IME input must stay here.
  const boundaryPosition = event.key === 'Home' ? 'start' : 'end';
  selectEditorText(source, selectAll ? 'all' : boundaryPosition, event.shiftKey);
}

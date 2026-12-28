import { activeElementFor } from './editor-dom.js';
import { isLiteralInput } from './input-rule-utils.js';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { InputRule } from '@milkdown/kit/prose/inputrules';
import { NodeSelection, TextSelection } from '@milkdown/kit/prose/state';
import type { EditorView, NodeView } from '@milkdown/kit/prose/view';
import type { NodeSchema } from '@milkdown/kit/transformer';
import { type $Remark, $inputRule, $nodeSchema, $remark, $view } from '@milkdown/kit/utils';
import remarkMath from 'remark-math';
import type { CherryMilkdownMathliveOptions } from '../types.js';
import { cherryWysiwygConfigCtx } from './config.js';
import {
  commitNativeInput,
  createNodeAction,
  readEditableSource,
  selectEditableSource,
  syncNativeInputValue,
} from './node-view-utils.js';

type Mathfield = HTMLElement & {
  value: string;
  readOnly: boolean;
  macros?: Record<string, string>;
  mathVirtualKeyboardPolicy?: 'auto' | 'manual';
  setValue?: (value: string, options?: { silenceNotifications?: boolean }) => void;
};

let mathliveReady: Promise<unknown> | undefined;
// MathLive shares one virtual keyboard across the fields in each document.
const keyboardOwner = new WeakMap<Document, Mathfield>();

function loadMathlive() {
  mathliveReady ??= import('mathlive');
  return mathliveReady;
}

function mathAttrs(node: ProseNode) {
  return {
    value: String(node.attrs.value ?? node.textContent ?? ''),
    source: String(node.attrs.source ?? ''),
  };
}

function mathSchemaSpec(inline: boolean): NodeSchema {
  const markdownType = inline ? 'inlineMath' : 'math';
  const tag = inline ? 'span' : 'div';
  return {
    group: inline ? 'inline' : 'block',
    inline,
    atom: true,
    selectable: true,
    defining: !inline,
    isolating: !inline,
    attrs: {
      value: { default: '', validate: 'string' as const },
      source: { default: '', validate: 'string' as const },
    },
    parseDOM: [
      {
        tag: `${tag}[data-cherry-math]`,
        getAttrs: (dom: HTMLElement) => ({
          value: dom.dataset.value ?? '',
          source: dom.dataset.source ?? '',
        }),
      },
    ],
    toDOM: (node: ProseNode) => [
      tag,
      {
        'data-cherry-math': inline ? 'inline' : 'block',
        'data-value': String(node.attrs.value ?? ''),
        'data-source': String(node.attrs.source ?? ''),
      },
    ],
    parseMarkdown: {
      match: (node: { type?: string }) => node.type === markdownType,
      runner: (state, node, type) =>
        state.addNode(type, { value: String(node.value ?? ''), source: String(node.source ?? '') }),
    },
    toMarkdown: {
      match: (node: ProseNode) => node.type.name === (inline ? 'cherry_math_inline' : 'cherry_math_block'),
      runner: (state, node) => {
        const attrs = mathAttrs(node);
        state.addNode(markdownType, undefined, attrs.value);
      },
    },
  };
}

export const cherryMathInlineSchema = $nodeSchema('cherry_math_inline', () => mathSchemaSpec(true));
export const cherryMathBlockSchema = $nodeSchema('cherry_math_block', () => mathSchemaSpec(false));
// Keep generated declarations on the public Kit and remark-math entrypoints.
export const cherryRemarkMath: $Remark<'cherryRemarkMath', Parameters<typeof remarkMath>[0]> = $remark(
  'cherryRemarkMath',
  () => remarkMath,
);
export const cherryLabelledMathSchema = $nodeSchema('cherry_labelled_math', () => ({
  group: 'block',
  content: 'paragraph cherry_math_block',
  defining: true,
  isolating: true,
  parseDOM: [{ tag: '[data-cherry-labelled-math]' }],
  toDOM: () => ['div', { 'data-cherry-labelled-math': '', class: 'cherry-labelled-math' }, 0],
  parseMarkdown: {
    match: (node) => node.type === 'cherryLabelledMath',
    runner: (state, node, type) => state.openNode(type).next(node.children).closeNode(),
  },
  toMarkdown: {
    match: (node) => node.type.name === 'cherry_labelled_math',
    runner: (state, node) => state.openNode('cherryLabelledMath').next(node.content).closeNode(),
  },
}));

function createMathView(
  node: ProseNode,
  view: EditorView,
  getPos: () => number | undefined,
  readOnly: boolean,
  options?: CherryMilkdownMathliveOptions,
  reportError?: (error: unknown) => void,
): NodeView {
  let visibilityObserver: IntersectionObserver | undefined;
  let activated = false;
  let composing = false;
  let sourcePanel: HTMLElement | undefined;
  let sourceElement: HTMLElement | undefined;
  let sourceToggle: HTMLButtonElement | undefined;

  let currentNode = node;

  const keyboardMode = readOnly ? 'off' : (options?.virtualKeyboardMode ?? 'auto');
  const dom = document.createElement(node.type.name === 'cherry_math_inline' ? 'span' : 'div');
  const lifetime = new dom.ownerDocument.defaultView!.AbortController();
  dom.className = `cherry-math cherry-math--${node.isInline ? 'inline' : 'block'}`;
  dom.dataset.cherryMath = node.isInline ? 'inline' : 'block';
  const field = document.createElement('math-field') as Mathfield;
  field.className = 'cherry-math__field';
  field.textContent = String(node.attrs.value ?? '');
  field.toggleAttribute('read-only', readOnly);
  // Use an attribute so policy applies whether MathLive has upgraded the field yet or not.
  field.setAttribute('math-virtual-keyboard-policy', keyboardMode === 'auto' ? 'auto' : 'manual');
  if (keyboardMode === 'off') field.dataset.cherryMathKeyboardOff = '';
  field.setAttribute('aria-label', node.isInline ? 'Inline formula' : 'Block formula');
  field.addEventListener('input', onInput, { signal: lifetime.signal });
  field.addEventListener('compositionstart', onCompositionStart, { signal: lifetime.signal });
  field.addEventListener('compositionend', onCompositionEnd, { signal: lifetime.signal });
  field.addEventListener('keydown', onKeyDown, { signal: lifetime.signal });
  field.addEventListener('focusin', onFocus, { signal: lifetime.signal });
  field.addEventListener('focusout', onFocusOut, { signal: lifetime.signal });
  field.addEventListener('pointerdown', activate, { signal: lifetime.signal });
  dom.append(field);
  if (!node.isInline) {
    const controls = document.createElement('span');
    controls.className = 'cherry-embed__controls cherry-math__controls';
    sourceToggle = createNodeAction('源码', '编辑块公式源码', toggleSource, readOnly, lifetime.signal);
    sourceToggle.setAttribute('aria-expanded', 'false');
    controls.append(sourceToggle);
    sourcePanel = document.createElement('pre');
    sourcePanel.className = 'cherry-embed__source cherry-math__source';
    sourcePanel.hidden = true;
    sourceElement = document.createElement('code');
    sourceElement.contentEditable = String(!readOnly);
    sourceElement.spellcheck = false;
    syncNativeInputValue(sourceElement, String(node.attrs.value ?? ''));
    sourceElement.addEventListener('input', onSourceInput, { signal: lifetime.signal });
    sourceElement.addEventListener('keydown', selectEditableSource, { signal: lifetime.signal });
    sourcePanel.append(sourceElement);
    dom.append(controls, sourcePanel);
  }
  if (typeof IntersectionObserver === 'undefined') {
    activate();
  } else {
    visibilityObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) activate();
      },
      { rootMargin: '300px 0px' },
    );
    visibilityObserver.observe(dom);
  }

  function setFieldValue(value: string, force = false) {
    if (!field.setValue) {
      field.textContent = value;
      return;
    }
    if (!force && field.value === value) return;
    field.setValue(value, { silenceNotifications: true });
  }

  function commit() {
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const { value } = field;
    if (value === currentNode.attrs.value) return;
    view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { value, source: '' }));
  }

  function commitValue(value: string) {
    const pos = getPos();
    if (typeof pos !== 'number' || value === currentNode.attrs.value) return;
    view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { value, source: '' }));
  }

  function onInput() {
    if (!composing) commit();
  }

  function onSourceInput() {
    const source = sourceElement;
    if (!source) return;
    commitNativeInput(source, () => commitValue(readEditableSource(source)));
  }

  function toggleSource() {
    if (!sourcePanel || !sourceToggle || !sourceElement) return;
    const open = sourcePanel.hidden === true;
    sourcePanel.hidden = !open;
    dom.classList.toggle('is-source-open', open);
    sourceToggle.classList.toggle('is-active', open);
    sourceToggle.setAttribute('aria-expanded', String(open));
    if (open) sourceElement.focus();
    else view.focus();
  }

  function onCompositionStart() {
    composing = true;
  }

  function getKeyboard() {
    return field.ownerDocument.defaultView?.mathVirtualKeyboard;
  }

  function onFocus() {
    activate();
    const keyboard = getKeyboard();
    const document = field.ownerDocument;
    if (!keyboard || keyboardOwner.get(document) === field) return;
    keyboardOwner.set(document, field);
    if (keyboardMode === 'off') {
      keyboard.addEventListener('before-virtual-keyboard-toggle', preventKeyboardOpening);
      if (keyboard.visible) keyboard.hide();
    } else if (keyboardMode === 'onfocus') {
      keyboard.show();
    }
  }

  function preventKeyboardOpening(event: Event) {
    const { detail } = event as CustomEvent<{ visible: boolean }>;
    if (detail?.visible && keyboardOwner.get(field.ownerDocument) === field) event.preventDefault();
  }

  function onFocusOut() {
    // Inspect focus after the handoff. Moving within MathLive or into another field
    // should not dismiss that field's keyboard.
    queueMicrotask(() => {
      if (activeElementFor(field) !== field) releaseKeyboard();
    });
  }

  function releaseKeyboard() {
    const keyboard = getKeyboard();
    if (keyboardMode === 'off') keyboard?.removeEventListener('before-virtual-keyboard-toggle', preventKeyboardOpening);
    const document = field.ownerDocument;
    if (keyboardOwner.get(document) !== field) return;
    keyboardOwner.delete(document);
    if (keyboard?.visible) keyboard.hide();
  }

  function activate() {
    if (lifetime.signal.aborted || activated) return;
    activated = true;
    visibilityObserver?.disconnect();
    visibilityObserver = undefined;
    void loadMathlive()
      .then(() => {
        if (lifetime.signal.aborted) return;
        // Configure the upgraded element before setting its value. Assigning
        // properties before definition shadows MathLive's setters on cold boot;
        // attributes alone can be bypassed by its deferred options on warm boot.
        field.readOnly = readOnly;
        field.mathVirtualKeyboardPolicy = keyboardMode === 'auto' ? 'auto' : 'manual';
        if (options?.macros) field.macros = options.macros;
        setFieldValue(String(currentNode.attrs.value ?? ''), true);
        if (activeElementFor(field) === field) onFocus();
      })
      .catch((error: unknown) => {
        if (!lifetime.signal.aborted) reportError?.(error);
      });
  }

  function onCompositionEnd() {
    composing = false;
    commit();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      view.focus();
      return;
    }
    if (event.key === 'Enter' && currentNode.isInline) {
      event.preventDefault();
      const pos = getPos();
      if (typeof pos === 'number') {
        view.dispatch(
          view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos + currentNode.nodeSize))),
        );
      }
      view.focus();
    }
  }

  return {
    dom,
    update(node: ProseNode) {
      if (node.type !== currentNode.type) return false;
      currentNode = node;
      setFieldValue(String(node.attrs.value ?? ''));
      if (sourceElement) syncNativeInputValue(sourceElement, String(node.attrs.value ?? ''));
      return true;
    },
    selectNode() {
      dom.classList.add('is-selected');
    },
    deselectNode() {
      dom.classList.remove('is-selected');
    },
    stopEvent(event: Event) {
      return dom.contains(event.target as Node);
    },
    ignoreMutation() {
      return true;
    },
    destroy() {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
      visibilityObserver?.disconnect();
      releaseKeyboard();
    },
  };
}

export const cherryMathInlineView = $view(cherryMathInlineSchema.node, (ctx) => (node, view, getPos) => {
  const config = ctx.get(cherryWysiwygConfigCtx.key);
  return createMathView(node, view, getPos, config.readonly, config.mathlive, (error) =>
    config.onError?.(error, 'render'),
  );
});

export const cherryMathBlockView = $view(cherryMathBlockSchema.node, (ctx) => (node, view, getPos) => {
  const config = ctx.get(cherryWysiwygConfigCtx.key);
  return createMathView(node, view, getPos, config.readonly, config.mathlive, (error) =>
    config.onError?.(error, 'render'),
  );
});

export const cherryMathInlineInputRule = $inputRule(
  (ctx) =>
    new InputRule(/\$([^$\n]+)\$$/, (state, match, start, end) => {
      if (isLiteralInput(state, start, end)) return null;
      const value = match[1] ?? '';
      return state.tr.replaceWith(start, end, cherryMathInlineSchema.type(ctx).create({ value, source: match[0] }));
    }),
);

export const cherryMathBlockInputRule = $inputRule(
  (ctx) =>
    new InputRule(/^\$\$\s$/, (state, _match, start, end) => {
      if (isLiteralInput(state, start, end)) return null;
      const resolved = state.doc.resolve(start);
      const type = cherryMathBlockSchema.type(ctx);
      if (resolved.parentOffset !== 0 || end !== resolved.end()) return null;
      if (!resolved.node(-1).canReplaceWith(resolved.index(-1), resolved.indexAfter(-1), type)) return null;
      const position = resolved.before();
      const transaction = state.tr.replaceWith(position, resolved.after(), type.create({ value: '', source: '' }));
      return transaction.setSelection(NodeSelection.create(transaction.doc, position));
    }),
);

export const cherryMath = [
  ...cherryRemarkMath,
  cherryMathInlineSchema,
  cherryMathBlockSchema,
  cherryLabelledMathSchema,
  cherryMathInlineView,
  cherryMathBlockView,
  cherryMathInlineInputRule,
  cherryMathBlockInputRule,
];

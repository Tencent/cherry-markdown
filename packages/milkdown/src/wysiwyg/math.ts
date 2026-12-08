import { activeElementFor } from './editor-dom.js';
import { isLiteralInput } from './input-rule-utils.js';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { InputRule } from '@milkdown/kit/prose/inputrules';
import { NodeSelection, TextSelection } from '@milkdown/kit/prose/state';
import type { EditorView, NodeView } from '@milkdown/kit/prose/view';
import type { NodeSchema } from '@milkdown/kit/transformer';
import { $inputRule, $nodeSchema, $remark, $view } from '@milkdown/kit/utils';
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
  return { value: String(node.attrs.value ?? node.textContent ?? ''), source: String(node.attrs.source ?? '') };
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
        getAttrs: (dom: HTMLElement) => ({ value: dom.dataset.value ?? '', source: dom.dataset.source ?? '' }),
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
export const cherryRemarkMath = $remark('cherryRemarkMath', () => remarkMath);

class MathNodeView implements NodeView {
  dom: HTMLElement;
  private node: ProseNode;
  private readonly field: Mathfield;
  private readonly view: EditorView;
  private readonly getPos: () => number | undefined;
  private readonly reportError?: (error: unknown) => void;
  private readonly keyboardMode: NonNullable<CherryMilkdownMathliveOptions['virtualKeyboardMode']>;
  private readonly readOnly: boolean;
  private readonly mathliveOptions?: CherryMilkdownMathliveOptions;
  private visibilityObserver?: IntersectionObserver;
  private activated = false;
  private destroyed = false;
  private composing = false;
  private sourcePanel?: HTMLElement;
  private source?: HTMLElement;
  private sourceToggle?: HTMLButtonElement;

  constructor(
    node: ProseNode,
    view: EditorView,
    getPos: () => number | undefined,
    readonly: boolean,
    options?: CherryMilkdownMathliveOptions,
    reportError?: (error: unknown) => void,
  ) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;
    this.reportError = reportError;
    this.readOnly = readonly;
    this.mathliveOptions = options;
    this.keyboardMode = readonly ? 'off' : (options?.virtualKeyboardMode ?? 'auto');
    this.dom = document.createElement(node.type.name === 'cherry_math_inline' ? 'span' : 'div');
    this.dom.className = `cherry-math cherry-math--${node.isInline ? 'inline' : 'block'}`;
    this.dom.dataset.cherryMath = node.isInline ? 'inline' : 'block';
    this.field = document.createElement('math-field') as Mathfield;
    this.field.className = 'cherry-math__field';
    this.field.textContent = String(node.attrs.value ?? '');
    this.field.toggleAttribute('read-only', readonly);
    // Use an attribute so policy applies whether MathLive has upgraded the field yet or not.
    this.field.setAttribute('math-virtual-keyboard-policy', this.keyboardMode === 'auto' ? 'auto' : 'manual');
    if (this.keyboardMode === 'off') this.field.dataset.cherryMathKeyboardOff = '';
    this.field.setAttribute('aria-label', node.isInline ? 'Inline formula' : 'Block formula');
    this.field.addEventListener('input', this.onInput);
    this.field.addEventListener('compositionstart', this.onCompositionStart);
    this.field.addEventListener('compositionend', this.onCompositionEnd);
    this.field.addEventListener('keydown', this.onKeyDown);
    this.field.addEventListener('focusin', this.onFocus);
    this.field.addEventListener('focusout', this.onFocusOut);
    this.field.addEventListener('pointerdown', this.activate);
    this.dom.append(this.field);
    if (!node.isInline) {
      const controls = document.createElement('span');
      controls.className = 'cherry-embed__controls cherry-math__controls';
      this.sourceToggle = createNodeAction('源码', '编辑块公式源码', this.toggleSource, readonly);
      this.sourceToggle.setAttribute('aria-expanded', 'false');
      controls.append(this.sourceToggle);
      this.sourcePanel = document.createElement('pre');
      this.sourcePanel.className = 'cherry-embed__source cherry-math__source';
      this.sourcePanel.hidden = true;
      this.source = document.createElement('code');
      this.source.contentEditable = String(!readonly);
      this.source.spellcheck = false;
      syncNativeInputValue(this.source, String(node.attrs.value ?? ''));
      this.source.addEventListener('input', this.onSourceInput);
      this.source.addEventListener('keydown', selectEditableSource);
      this.sourcePanel.append(this.source);
      this.dom.append(controls, this.sourcePanel);
    }
    if (typeof IntersectionObserver === 'undefined') {
      this.activate();
    } else {
      this.visibilityObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) this.activate();
        },
        { rootMargin: '300px 0px' },
      );
      this.visibilityObserver.observe(this.dom);
    }
  }

  update(node: ProseNode) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.setFieldValue(String(node.attrs.value ?? ''));
    if (this.source) syncNativeInputValue(this.source, String(node.attrs.value ?? ''));
    return true;
  }

  selectNode() {
    this.dom.classList.add('is-selected');
  }

  deselectNode() {
    this.dom.classList.remove('is-selected');
  }

  stopEvent(event: Event) {
    return this.dom.contains(event.target as Node);
  }

  ignoreMutation() {
    return true;
  }

  destroy() {
    this.destroyed = true;
    this.visibilityObserver?.disconnect();
    this.releaseKeyboard();
    this.field.removeEventListener('input', this.onInput);
    this.field.removeEventListener('compositionstart', this.onCompositionStart);
    this.field.removeEventListener('compositionend', this.onCompositionEnd);
    this.field.removeEventListener('keydown', this.onKeyDown);
    this.field.removeEventListener('focusin', this.onFocus);
    this.field.removeEventListener('focusout', this.onFocusOut);
    this.field.removeEventListener('pointerdown', this.activate);
    this.source?.removeEventListener('input', this.onSourceInput);
    this.source?.removeEventListener('keydown', selectEditableSource);
  }

  private setFieldValue(value: string, force = false) {
    if (!this.field.setValue) {
      this.field.textContent = value;
      return;
    }
    if (!force && this.field.value === value) return;
    this.field.setValue(value, { silenceNotifications: true });
  }

  private commit() {
    const pos = this.getPos();
    if (typeof pos !== 'number') return;
    const { value } = this.field;
    if (value === this.node.attrs.value) return;
    this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, undefined, { value, source: '' }));
  }

  private commitValue(value: string) {
    const pos = this.getPos();
    if (typeof pos !== 'number' || value === this.node.attrs.value) return;
    this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, undefined, { value, source: '' }));
  }

  private onInput = () => {
    if (!this.composing) this.commit();
  };

  private onSourceInput = () => {
    const source = this.source;
    if (!source) return;
    commitNativeInput(source, () => this.commitValue(readEditableSource(source)));
  };

  private toggleSource = () => {
    if (!this.sourcePanel || !this.sourceToggle || !this.source) return;
    const open = this.sourcePanel.hidden === true;
    this.sourcePanel.hidden = !open;
    this.dom.classList.toggle('is-source-open', open);
    this.sourceToggle.classList.toggle('is-active', open);
    this.sourceToggle.setAttribute('aria-expanded', String(open));
    if (open) this.source.focus();
    else this.view.focus();
  };

  private onCompositionStart = () => {
    this.composing = true;
  };

  private get keyboard() {
    return this.field.ownerDocument.defaultView?.mathVirtualKeyboard;
  }

  private onFocus = () => {
    this.activate();
    const { keyboard } = this;
    const document = this.field.ownerDocument;
    if (!keyboard || keyboardOwner.get(document) === this.field) return;
    keyboardOwner.set(document, this.field);
    if (this.keyboardMode === 'off') {
      keyboard.addEventListener('before-virtual-keyboard-toggle', this.preventKeyboardOpening);
      if (keyboard.visible) keyboard.hide();
    } else if (this.keyboardMode === 'onfocus') {
      keyboard.show();
    }
  };

  private preventKeyboardOpening = (event: Event) => {
    const { detail } = event as CustomEvent<{ visible: boolean }>;
    if (detail?.visible && keyboardOwner.get(this.field.ownerDocument) === this.field) event.preventDefault();
  };

  private onFocusOut = () => {
    // Inspect focus after the handoff. Moving within MathLive or into another field
    // should not dismiss that field's keyboard.
    queueMicrotask(() => {
      if (activeElementFor(this.field) !== this.field) this.releaseKeyboard();
    });
  };

  private releaseKeyboard() {
    const { keyboard } = this;
    if (this.keyboardMode === 'off')
      keyboard?.removeEventListener('before-virtual-keyboard-toggle', this.preventKeyboardOpening);
    const document = this.field.ownerDocument;
    if (keyboardOwner.get(document) !== this.field) return;
    keyboardOwner.delete(document);
    if (keyboard?.visible) keyboard.hide();
  }

  private activate = () => {
    if (this.activated) return;
    this.activated = true;
    this.visibilityObserver?.disconnect();
    this.visibilityObserver = undefined;
    void loadMathlive()
      .then(() => {
        if (this.destroyed) return;
        // Configure the upgraded element before setting its value. Assigning
        // properties before definition shadows MathLive's setters on cold boot;
        // attributes alone can be bypassed by its deferred options on warm boot.
        this.field.readOnly = this.readOnly;
        this.field.mathVirtualKeyboardPolicy = this.keyboardMode === 'auto' ? 'auto' : 'manual';
        if (this.mathliveOptions?.macros) this.field.macros = this.mathliveOptions.macros;
        this.setFieldValue(String(this.node.attrs.value ?? ''), true);
        if (activeElementFor(this.field) === this.field) this.onFocus();
      })
      .catch((error: unknown) => {
        if (!this.destroyed) this.reportError?.(error);
      });
  };

  private onCompositionEnd = () => {
    this.composing = false;
    this.commit();
  };

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.view.focus();
      return;
    }
    if (event.key === 'Enter' && this.node.isInline) {
      event.preventDefault();
      const pos = this.getPos();
      if (typeof pos === 'number') {
        this.view.dispatch(
          this.view.state.tr.setSelection(TextSelection.near(this.view.state.doc.resolve(pos + this.node.nodeSize))),
        );
      }
      this.view.focus();
    }
  };
}

export const cherryMathInlineView = $view(cherryMathInlineSchema.node, (ctx) => (node, view, getPos) => {
  const config = ctx.get(cherryWysiwygConfigCtx.key);
  return new MathNodeView(node, view, getPos, config.readonly, config.mathlive, (error) =>
    config.onError?.(error, 'render'),
  );
});

export const cherryMathBlockView = $view(cherryMathBlockSchema.node, (ctx) => (node, view, getPos) => {
  const config = ctx.get(cherryWysiwygConfigCtx.key);
  return new MathNodeView(node, view, getPos, config.readonly, config.mathlive, (error) =>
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

import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { NodeSelection, type Transaction } from '@milkdown/kit/prose/state';
import { closeHistory } from '@milkdown/kit/prose/history';
import type { EditorView, NodeView, ViewMutationRecord } from '@milkdown/kit/prose/view';
import { $view } from '@milkdown/kit/utils';
import { cherryWysiwygConfigCtx } from '../config.js';
import { createEditableLabel, createNodeAction, syncNativeInputValue } from '../node-view-utils.js';
import { cherryCompoundItemSchema, cherryPanelSchema, cherryDetailSchema } from './node-schemas.js';

function createCompoundAction(
  view: EditorView,
  label: string,
  title: string,
  action: () => void,
  readonly: boolean,
  signal: AbortSignal,
) {
  return createNodeAction(
    label,
    title,
    () => {
      view.dispatch(closeHistory(view.state.tr));
      action();
    },
    readonly,
    signal,
  );
}

function compoundItemContentClass(role: string) {
  if (role === 'detail-item') return ' cherry-detail-body';
  if (role === 'tab') return ' cherry-tabs-item__content';
  if (role === 'timeline-item') return ' cherry-timeline--desc';
  return '';
}

function createCompoundItemView(
  node: ProseNode,
  view: EditorView,
  getPos: () => number | undefined,
  readOnly: boolean,
): NodeView {
  let currentNode = node;

  const role = String(node.attrs.role);
  // Do not use a native <details>/<summary> pair here.  Browsers place
  // non-summary children outside the collapsed box, which makes the hidden
  // header overlap following ProseMirror nodes and steals pointer events.
  // The disclosure button below owns this small, predictable state instead.
  const dom = document.createElement('section');
  const lifetime = new dom.ownerDocument.defaultView!.AbortController();
  dom.className = 'cherry-compound-item';
  if (role === 'column') dom.classList.add('cherry-panel--col');
  dom.dataset.role = role;
  if (role === 'detail-item') dom.classList.add('cherry-compound-item--detail');
  dom.dataset.open = String(Boolean(node.attrs.open));
  // A native <summary> toggles the whole <details> element for every click,
  // including text selection.  Use a regular header and keep disclosure as
  // an explicit control so the title remains directly editable.
  const header = document.createElement('header');

  header.className = 'cherry-compound-item__header';
  const disclosure = createCompoundAction(
    view,
    node.attrs.open ? '⌄' : '›',
    '切换默认展开状态',
    () => {
      updateAttrs({ open: !currentNode.attrs.open });
    },
    readOnly,
    lifetime.signal,
  );
  disclosure.className = 'cherry-compound-item__disclosure';
  disclosure.setAttribute('aria-expanded', String(Boolean(node.attrs.open)));
  disclosure.hidden = node.attrs.role !== 'detail-item';
  const labelInput = createEditableLabel(
    'cherry-compound-item__label',
    String(node.attrs.label ?? ''),
    node.attrs.role === 'column' ? '' : '直接输入标题',
    readOnly,
    updateLabel,
    () => view.dispatch(closeHistory(view.state.tr)),
    lifetime.signal,
  );
  labelInput.required = role !== 'column';
  labelInput.hidden = node.attrs.role === 'column';
  const actions = document.createElement('span');
  actions.className = 'cherry-node-actions';
  actions.append(
    createCompoundAction(view, '←', '向前移动', () => move(-1), readOnly, lifetime.signal),
    createCompoundAction(view, '→', '向后移动', () => move(1), readOnly, lifetime.signal),
    createCompoundAction(view, '×', '删除项目', remove, readOnly, lifetime.signal),
  );
  header.append(disclosure, labelInput, actions);
  header.addEventListener('click', selectItemFromHeader, { signal: lifetime.signal });
  const contentDOM = document.createElement('div');
  contentDOM.className = `cherry-compound-item__content${compoundItemContentClass(role)}`;
  if (role === 'tab') dom.classList.add('cherry-tabs-item');
  if (role === 'timeline-item') dom.classList.add('cherry-timeline--item');
  dom.append(header, contentDOM);

  function selectItemFromHeader(event: MouseEvent) {
    // Wait for a completed click before selecting the whole item. Selecting on
    // mousedown steals drag-selection gestures that begin in the header.
    if (event.target !== event.currentTarget) return;
    const pos = getPos();
    if (typeof pos !== 'number') return;
    event.preventDefault();
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    view.focus();
  }

  function updateAttrs(attrs: Record<string, unknown>) {
    const pos = resolvePos();
    if (typeof pos === 'number') {
      const transaction = view.state.tr.setNodeMarkup(pos, undefined, {
        ...currentNode.attrs,
        ...attrs,
      });
      clearParentSource(transaction, pos);
      view.dispatch(transaction);
    }
  }

  function updateLabel(draft: string) {
    const label = draft.trim() || String(currentNode.attrs.label ?? '');
    if (label !== currentNode.attrs.label) updateAttrs({ label });
  }

  function remove() {
    const pos = resolvePos();
    if (typeof pos !== 'number') return;
    const resolved = view.state.doc.resolve(pos);
    const { parent } = resolved;
    if (parent.type.name === 'cherry_detail' && parent.childCount === 1) {
      const from = resolved.before();
      view.dispatch(view.state.tr.delete(from, from + parent.nodeSize));
      return;
    }
    const transaction = view.state.tr.delete(pos, pos + currentNode.nodeSize);
    clearParentSource(transaction, pos);
    view.dispatch(transaction);
  }

  function clearParentSource(transaction: Transaction, position: number) {
    try {
      const resolved = view.state.doc.resolve(position);
      const parentPosition = resolved.before(resolved.depth);
      const parent = transaction.doc.nodeAt(parentPosition);
      if (parent?.type.name === 'cherry_panel') {
        transaction.setNodeMarkup(parentPosition, undefined, { ...parent.attrs, source: '' });
      }
    } catch {
      // The parent may be mapped away while deleting the final child. The
      // transaction still contains the requested local edit in that case.
    }
  }

  function resolvePos() {
    try {
      const direct = getPos();
      if (typeof direct === 'number') return direct;
    } catch {
      // Fall through while ProseMirror is mapping a transaction.
    }
    try {
      const mapped = view.posAtDOM(dom, 0);
      for (const candidate of [mapped, mapped - 1]) {
        if (candidate >= 0 && view.state.doc.nodeAt(candidate)?.type === currentNode.type) return candidate;
      }
    } catch {
      // The DOM can be detached briefly during an external Markdown update.
    }
    return undefined;
  }

  function move(direction: -1 | 1) {
    const pos = resolvePos();
    if (typeof pos !== 'number') return;
    const resolved = view.state.doc.resolve(pos);
    const { parent } = resolved;
    const index = resolved.index();
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= parent.childCount) return;
    const target = parent.child(targetIndex);
    const targetPos = direction < 0 ? pos - target.nodeSize : pos + currentNode.nodeSize + target.nodeSize;
    const transaction = view.state.tr.delete(pos, pos + currentNode.nodeSize);
    transaction.insert(direction < 0 ? targetPos : targetPos - currentNode.nodeSize, currentNode);
    const parentPosition = resolved.before(resolved.depth);
    const parentNode = transaction.doc.nodeAt(parentPosition);
    if (parentNode?.type.name === 'cherry_panel') {
      transaction.setNodeMarkup(parentPosition, undefined, { ...parentNode.attrs, source: '' });
    }
    view.dispatch(transaction);
  }

  return {
    dom,
    contentDOM,
    update(node: ProseNode) {
      if (node.type !== currentNode.type || node.attrs.role !== currentNode.attrs.role) return false;
      currentNode = node;
      syncNativeInputValue(labelInput, String(node.attrs.label ?? ''));
      dom.dataset.role = String(node.attrs.role);
      disclosure.textContent = node.attrs.open ? '⌄' : '›';
      disclosure.setAttribute('aria-expanded', String(Boolean(node.attrs.open)));
      dom.dataset.open = String(Boolean(node.attrs.open));
      return true;
    },
    selectNode() {
      dom.classList.add('is-selected');
    },
    deselectNode() {
      dom.classList.remove('is-selected');
    },
    stopEvent(event: Event) {
      const target = event.target as HTMLElement;
      return labelInput.contains(target) || Boolean(target.closest('button'));
    },
    ignoreMutation(mutation: ViewMutationRecord) {
      return labelInput.contains(mutation.target);
    },
    destroy() {
      lifetime.abort();
    },
  };
}

const PANEL_KINDS = ['panel', 'primary', 'info', 'warning', 'danger', 'success'];

function compoundNativeClass(node: ProseNode, kind: string, isPanel: boolean) {
  if (node.type.name === 'cherry_detail') return 'cherry-detail';
  if (isPanel) return `cherry-panel cherry-panel__${kind === 'panel' ? 'primary' : kind}`;
  if (kind === 'tabs') return 'cherry-tabs';
  if (kind === 'timeline') return 'cherry-timeline cherry-timeline__vertical';
  return '';
}

function createCompoundView(
  node: ProseNode,
  view: EditorView,
  getPos: () => number | undefined,
  readOnly: boolean,
): NodeView {
  let currentNode = node;

  const dom = document.createElement('section');
  const lifetime = new dom.ownerDocument.defaultView!.AbortController();
  dom.dataset.cherryCompound = node.type.name;
  const header = document.createElement('header');
  header.className = 'cherry-compound__header';
  const kindButton = createCompoundAction(
    view,
    String(node.attrs.kind),
    '切换块类型',
    cycleKind,
    readOnly,
    lifetime.signal,
  );
  kindButton.className = 'cherry-compound__kind';
  const titleInput = createEditableLabel(
    'cherry-compound__title',
    String(node.attrs.title ?? ''),
    '直接输入标题',
    readOnly,
    updateTitle,
    () => view.dispatch(closeHistory(view.state.tr)),
    lifetime.signal,
  );
  titleInput.hidden = node.type.name === 'cherry_detail';
  const actions = document.createElement('span');
  actions.className = 'cherry-node-actions';
  const addButton = createCompoundAction(view, '＋', '增加项目', addItem, readOnly, lifetime.signal);
  actions.append(kindButton, addButton);
  header.append(titleInput, actions);
  const contentDOM = document.createElement('div');
  contentDOM.className = 'cherry-compound__content';
  dom.append(header, contentDOM);
  sync(node);

  function sync(node: ProseNode) {
    const kind = node.type.name === 'cherry_detail' ? 'detail' : String(node.attrs.kind);
    const isPanel = node.type.name !== 'cherry_detail' && /^(panel|primary|info|warning|danger|success)$/.test(kind);
    const cherryClass = compoundNativeClass(node, kind, isPanel);
    dom.className = `cherry-compound cherry-compound--${kind} ${cherryClass}`.trim();
    const header = titleInput.parentElement;
    if (header) {
      header.className = `cherry-compound__header${isPanel ? ' cherry-panel--title' : ''}${
        isPanel && node.attrs.title ? ' cherry-panel--title__not-empty' : ''
      }`;
    }
    contentDOM.className = `cherry-compound__content${isPanel ? ' cherry-panel--body' : ''}`;
    if (kind === 'cols') {
      contentDOM.classList.add('cherry-panel-cols', 'cherry-panel-cols__cols');
      contentDOM.style.setProperty('--cols', String(node.childCount));
    } else {
      contentDOM.style.removeProperty('--cols');
    }
    titleInput.hidden = node.type.name === 'cherry_detail' || kind === 'cols';
    kindButton.hidden = node.type.name === 'cherry_detail';
    kindButton.textContent = kind;
    addButton.hidden =
      readOnly ||
      (node.type.name !== 'cherry_detail' && !['cols', 'tabs', 'timeline'].includes(String(node.attrs.kind)));
    syncNativeInputValue(titleInput, String(node.attrs.title ?? ''));
  }

  function setAttrs(attrs: Record<string, unknown>) {
    const pos = getPos();
    if (typeof pos === 'number') {
      view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...currentNode.attrs, ...attrs, source: '' }));
    }
  }

  function updateTitle(draft: string) {
    const title = draft.trim().replace(/\s+/g, ' ');
    if (title !== currentNode.attrs.title) setAttrs({ title });
  }

  function cycleKind() {
    if (currentNode.type.name === 'cherry_detail') return;
    const current = PANEL_KINDS.indexOf(String(currentNode.attrs.kind));
    if (current < 0) return;
    const kind = PANEL_KINDS[(current + 1) % PANEL_KINDS.length] ?? 'panel';
    setAttrs({ kind, rawType: kind });
  }

  function addItem() {
    const kind = String(currentNode.attrs.kind);
    if (currentNode.type.name !== 'cherry_detail' && !['cols', 'tabs', 'timeline'].includes(kind)) return;
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const itemType = view.state.schema.nodes.cherry_compound_item;
    const { paragraph } = view.state.schema.nodes;
    if (!itemType || !paragraph) return;
    let role = 'timeline-item';
    if (currentNode.type.name === 'cherry_detail') role = 'detail-item';
    else if (kind === 'cols') role = 'column';
    else if (kind === 'tabs') role = 'tab';
    const item = itemType.create({ role, label: role === 'column' ? '' : '新项目', open: false }, paragraph.create());
    view.dispatch(view.state.tr.insert(pos + currentNode.nodeSize - 1, item).scrollIntoView());
  }

  return {
    dom,
    contentDOM,
    update(node: ProseNode) {
      if (node.type !== currentNode.type) return false;
      currentNode = node;
      sync(node);
      return true;
    },
    selectNode() {
      dom.classList.add('is-selected');
    },
    deselectNode() {
      dom.classList.remove('is-selected');
    },
    stopEvent(event: Event) {
      const target = event.target as HTMLElement;
      return (
        titleInput.contains(target) ||
        Boolean(target.closest('button')) ||
        Boolean(target.closest('input[data-placeholder]'))
      );
    },
    ignoreMutation(mutation: ViewMutationRecord) {
      return titleInput.contains(mutation.target);
    },
    destroy() {
      lifetime.abort();
    },
  };
}

export const cherryCompoundItemView = $view(
  cherryCompoundItemSchema.node,
  (ctx) => (node, view, getPos) =>
    createCompoundItemView(node, view, getPos, ctx.get(cherryWysiwygConfigCtx.key).readonly),
);
export const cherryPanelView = $view(
  cherryPanelSchema.node,
  (ctx) => (node, view, getPos) => createCompoundView(node, view, getPos, ctx.get(cherryWysiwygConfigCtx.key).readonly),
);
export const cherryDetailView = $view(
  cherryDetailSchema.node,
  (ctx) => (node, view, getPos) => createCompoundView(node, view, getPos, ctx.get(cherryWysiwygConfigCtx.key).readonly),
);

import { activeElementFor, editableSurfaceOwnsNode } from '../editor-dom.js';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { Plugin } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view';
import type { EditorView, NodeView, ViewMutationRecord } from '@milkdown/kit/prose/view';
import { $prose, $view } from '@milkdown/kit/utils';
import { cherryWysiwygConfigCtx } from '../config.js';
import {
  commitNativeInput,
  readEditableSource,
  selectEditableSource,
  selectSourceOwner,
  syncNativeInputValue,
} from '../node-view-utils.js';
import {
  cherryTocSchema,
  cherryFrontmatterSchema,
  cherryCommentDefinitionSchema,
  cherryLinkTargetSchema,
} from './node-schemas.js';

function createLinkTargetView(initialNode: ProseNode): NodeView {
  let node = initialNode;
  const dom = document.createElement('span');
  dom.className = 'cherry-link-target';
  dom.contentEditable = 'false';

  function sync() {
    dom.dataset.target = String(node.attrs.target ?? '');
  }

  sync();
  return {
    dom,
    update(next) {
      if (next.type !== node.type) return false;
      node = next;
      sync();
      return true;
    },
    ignoreMutation() {
      return true;
    },
  };
}

function headingId(node: ProseNode, usedIds: Map<string, number>) {
  const baseId = node.textContent.toLowerCase().trim().replace(/\s+/g, '-');
  if (!baseId) return '';
  const occurrence = (usedIds.get(baseId) ?? 0) + 1;
  usedIds.set(baseId, occurrence);
  return occurrence === 1 ? baseId : `${baseId}-#${occurrence}`;
}

const HEADINGS_CHANGE = 'cherry-milkdown:headings-change';
const headingsCache = new WeakMap<
  ProseNode,
  {
    entries: Array<{ position: number; size: number; id: string; text: string; level: number }>;
    signature: string;
  }
>();

function readHeadings(doc: ProseNode) {
  const cached = headingsCache.get(doc);
  if (cached) return cached;
  const entries: Array<{ position: number; size: number; id: string; text: string; level: number }> = [];
  const usedIds = new Map<string, number>();
  doc.descendants((node, position) => {
    if (node.type.name !== 'heading') return;
    entries.push({
      position,
      size: node.nodeSize,
      id: headingId(node, usedIds),
      text: node.textContent,
      level: Number(node.attrs.level ?? 1),
    });
  });
  const headings = { entries, signature: JSON.stringify(entries.map(({ id, text, level }) => [id, text, level])) };
  headingsCache.set(doc, headings);
  return headings;
}

export function navigateToHeading(view: EditorView, id: string) {
  try {
    id = decodeURIComponent(id);
  } catch {
    // A literal percent sign is also a valid heading id.
  }
  const target = Array.from(view.dom.querySelectorAll<HTMLElement>('[id]')).find((element) => element.id === id);
  if (!target?.isConnected) return false;
  const active = activeElementFor(view.dom);
  if (active instanceof HTMLElement) active.blur();
  const document = view.dom.ownerDocument;
  let container = target.parentElement;
  while (container && container !== document.body) {
    const style = document.defaultView!.getComputedStyle(container);
    if (/^(?:auto|scroll)$/.test(style.overflowY) && container.scrollHeight > container.clientHeight) {
      const offset = target.getBoundingClientRect().top - container.getBoundingClientRect().top;
      container.scrollTop += offset - (Number.parseFloat(style.paddingTop) || 0);
      return true;
    }
    container = container.parentElement;
  }
  target.scrollIntoView({ block: 'start' });
  return true;
}

function renderToc(view: EditorView) {
  const document = view.dom.ownerDocument;
  const nav = document.createElement('div');
  nav.className = 'toc';
  const title = document.createElement('div');
  title.className = 'toc-title';
  title.textContent = '目录';
  const list = document.createElement('ul');
  readHeadings(view.state.doc).entries.forEach(({ id, text, level }) => {
    const item = document.createElement('li');
    item.className = 'toc-li';
    const link = document.createElement('a');
    link.className = `level-${level}`;
    link.setAttribute('href', id ? `#${id}` : '#');
    link.target = '_self';
    link.textContent = text;
    item.append(link);
    list.append(item);
  });
  nav.append(title, list.childElementCount ? list : Object.assign(document.createElement('span'), { textContent: '' }));
  return nav;
}

function createSourceLeafView(
  node: ProseNode,
  view: EditorView,
  getPos: () => number | undefined,
  readonly: boolean,
): NodeView {
  const document = view.dom.ownerDocument;
  const dom = document.createElement('section');
  const lifetime = new document.defaultView!.AbortController();
  let currentNode = node;
  let sourceElement: HTMLElement | undefined;
  let sourceToggle: HTMLButtonElement | undefined;
  let tocRefreshFrame: number | undefined;
  let renderedHeadings: string | undefined;
  function initialize() {
    dom.className = `cherry-source-node cherry-source-node--${node.type.name}`;
    if (node.type.name === 'cherry_toc') {
      view.dom.addEventListener(HEADINGS_CHANGE, refreshToc, { signal: lifetime.signal });
      dom.addEventListener('mousedown', prepareTocNavigation, { signal: lifetime.signal });
      dom.addEventListener('click', navigateToc, { signal: lifetime.signal });
      refreshToc();
      scheduleTocRefresh();
      return;
    }
    const frontmatter = node.type.name === 'cherry_frontmatter';
    dom.hidden = frontmatter && readonly;
    if (frontmatter && !readonly) {
      sourceToggle = document.createElement('button');
      sourceToggle.type = 'button';
      sourceToggle.setAttribute('aria-expanded', 'false');
      sourceToggle.addEventListener('click', toggleSource, { signal: lifetime.signal });
    }
    const header = sourceToggle ?? document.createElement('header');
    header.className = 'cherry-source-node__header';
    const label = document.createElement('span');
    label.textContent = node.type.name === 'cherry_frontmatter' ? '文档属性' : '引用定义';
    const hint = document.createElement('span');
    hint.className = 'cherry-source-node__hint';
    hint.textContent = sourceToggle ? '点击原位编辑' : '';
    header.append(label, hint);
    sourceElement = document.createElement('code');
    sourceElement.className = 'cherry-source-node__source';
    sourceElement.contentEditable = String(!readonly);
    sourceElement.spellcheck = false;
    syncNativeInputValue(sourceElement, String(node.attrs.source ?? ''));
    sourceElement.hidden = node.type.name === 'cherry_frontmatter';
    sourceElement.addEventListener('focus', onSourceFocus, { signal: lifetime.signal });
    sourceElement.addEventListener('input', commitSource, { signal: lifetime.signal });
    sourceElement.addEventListener('keydown', selectEditableSource, { signal: lifetime.signal });
    dom.append(header, sourceElement);
  }
  initialize();
  function setExpanded(expanded: boolean) {
    if (!sourceElement) return;
    sourceElement.hidden = !expanded;
    dom.classList.toggle('is-expanded', expanded);
    sourceToggle?.setAttribute('aria-expanded', String(expanded));
  }
  function toggleSource() {
    if (!sourceElement) return;
    setExpanded(Boolean(sourceElement.hidden));
    if (!sourceElement.hidden) sourceElement.focus();
  }
  function onSourceFocus() {
    return selectSourceOwner(view, getPos());
  }
  function refreshToc() {
    if (lifetime.signal.aborted || currentNode.type.name !== 'cherry_toc') return;
    const { signature } = readHeadings(view.state.doc);
    if (signature === renderedHeadings) return;
    renderedHeadings = signature;
    dom.replaceChildren(renderToc(view));
  }
  function scheduleTocRefresh() {
    if (tocRefreshFrame !== undefined) cancelAnimationFrame(tocRefreshFrame);
    tocRefreshFrame = requestAnimationFrame(() => {
      tocRefreshFrame = undefined;
      refreshToc();
    });
  }
  function navigateToc(event: Event) {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    if (!(link instanceof HTMLAnchorElement)) return;
    event.preventDefault();
    event.stopPropagation();
    const id = link.hash.slice(1);
    if (!id) return;
    if (!navigateToHeading(view, id)) return;
    try {
      document.defaultView!.history.pushState(null, '', `#${id}`);
    } catch {
      // Navigation is still complete when history is unavailable (for example,
      // an embedded file preview with an opaque origin).
    }
  }
  function prepareTocNavigation(event: MouseEvent) {
    if (event.button !== 0) return;
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    if (!link) return;
    event.preventDefault();
    event.stopPropagation();
  }
  function commitSource() {
    if (!sourceElement) return;
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const source = readEditableSource(sourceElement);
    commitNativeInput(sourceElement, () => {
      view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...currentNode.attrs, source }));
    });
  }
  return {
    dom,
    update(node: ProseNode) {
      if (node.type !== currentNode.type) return false;
      currentNode = node;
      if (node.type.name === 'cherry_toc') scheduleTocRefresh();
      if (sourceElement) syncNativeInputValue(sourceElement, String(node.attrs.source ?? ''));
      return true;
    },
    selectNode() {
      dom.classList.add('is-selected');
    },
    deselectNode() {
      dom.classList.remove('is-selected');
    },
    stopEvent(event: Event) {
      if (currentNode.type.name === 'cherry_toc') {
        return Boolean((event.target as Element | null)?.closest('a'));
      }
      return Boolean(sourceElement?.contains(event.target as Node) || sourceToggle?.contains(event.target as Node));
    },
    ignoreMutation(mutation: ViewMutationRecord) {
      if (currentNode.type.name === 'cherry_toc') return true;
      return Boolean(sourceElement?.contains(mutation.target));
    },
    destroy() {
      lifetime.abort();
      if (tocRefreshFrame !== undefined) cancelAnimationFrame(tocRefreshFrame);
    },
  };
}

export const cherryTocView = $view(
  cherryTocSchema.node,
  (ctx) => (node, view, getPos) =>
    createSourceLeafView(node, view, getPos, ctx.get(cherryWysiwygConfigCtx.key).readonly),
);
export const cherryFrontmatterView = $view(
  cherryFrontmatterSchema.node,
  (ctx) => (node, view, getPos) =>
    createSourceLeafView(node, view, getPos, ctx.get(cherryWysiwygConfigCtx.key).readonly),
);
export const cherryCommentDefinitionView = $view(
  cherryCommentDefinitionSchema.node,
  (ctx) => (node, view, getPos) =>
    createSourceLeafView(node, view, getPos, ctx.get(cherryWysiwygConfigCtx.key).readonly),
);

export const cherryLinkTargetView = $view(cherryLinkTargetSchema.node, () => (node) => createLinkTargetView(node));

// Applying target during NodeView construction mutates DOM owned by
// ProseMirror. With many links that mutation is observed as an edit, redraws
// the marker and schedules the same mutation again. Resolve the adjacent
// marker only for the user's actual click, before the browser follows it.
export const cherryLinkTargetClickPlugin = $prose(
  () =>
    new Plugin({
      props: {
        handleDOMEvents: {
          mousedown: (_view, event) => {
            const anchor = event.target instanceof Element ? event.target.closest('a.anchor') : null;
            if (!anchor) return false;
            // A widget does not have an editable selection. Keep the existing
            // caret from scrolling the document between pointer down and click.
            event.preventDefault();
            return true;
          },
          click: (view, event) => {
            const origin = event.target;
            const link = origin instanceof Element ? origin.closest('a') : null;
            if (!(link instanceof HTMLAnchorElement) || link.closest('.cherry-source-node--cherry_toc')) return false;
            // Heading widgets are editor navigation controls. Other links
            // participate in editable text only inside the document surface;
            // renderer-owned previews retain their native click behavior.
            if (!link.classList.contains('anchor') && !editableSurfaceOwnsNode(view.dom, link)) return false;
            const rawHref = link.getAttribute('href') ?? '';
            const marker = link?.nextElementSibling;
            const target = marker?.classList.contains('cherry-link-target')
              ? (marker.getAttribute('data-target') ?? '')
              : '';

            // Never mutate attributes on ProseMirror-owned link DOM here.
            // Its DOMObserver would parse the whole paragraph again and turn
            // preserved Markdown newlines between inline nodes into spaces,
            // visibly moving the focused link onto the preceding line.
            if (!view.editable) {
              if (!target || target === '_self') return false;
              event.preventDefault();
              event.stopPropagation();
              if (/^(?:https?:|mailto:|tel:)/i.test(rawHref)) {
                window.open(link.href, target, target === '_blank' ? 'noopener' : undefined);
              }
              return true;
            }

            event.preventDefault();
            if (!/^(?:https?:|mailto:|tel:)/i.test(rawHref)) {
              if (event.metaKey || event.ctrlKey) return true;
              const id = link.hash.slice(1);
              if (!id || !navigateToHeading(view, id)) return true;
              try {
                window.history.pushState(null, '', `#${id}`);
              } catch {
                // Embedded opaque-origin previews can still scroll without a hash.
              }
              return true;
            }
            if (!event.metaKey && !event.ctrlKey) return false;

            event.stopPropagation();
            if (!/^(?:https?:|mailto:|tel:)/i.test(link.href)) return true;
            window.open(link.href, target || '_blank', target === '_blank' || !target ? 'noopener' : undefined);
            return true;
          },
        },
      },
    }),
);

export const cherryTocRefreshPlugin = $prose(
  () =>
    new Plugin({
      props: {
        decorations(state) {
          const anchors: Decoration[] = [];
          readHeadings(state.doc).entries.forEach(({ id, position, size, text }) => {
            if (!id) return;
            // Milkdown's heading schema does not always serialize an id. Add
            // the same stable runtime anchor contract as Cherry without
            // mutating the document or its Markdown.
            anchors.push(Decoration.node(position, position + size, { id }));
            anchors.push(
              Decoration.widget(
                position + 1,
                () => {
                  const anchor = document.createElement('a');
                  anchor.className = 'anchor';
                  anchor.href = `#${id}`;
                  anchor.target = '_self';
                  anchor.contentEditable = 'false';
                  anchor.setAttribute('aria-label', `定位到 ${text}`);
                  return anchor;
                },
                { side: -1, key: `heading-anchor:${id}:${text}` },
              ),
            );
          });
          return DecorationSet.create(state.doc, anchors);
        },
      },
      view: (view) => {
        let { signature } = readHeadings(view.state.doc);
        return {
          update: (view, previousState) => {
            if (previousState.doc === view.state.doc) return;
            const next = readHeadings(view.state.doc).signature;
            if (next === signature) return;
            signature = next;
            view.dom.dispatchEvent(new Event(HEADINGS_CHANGE));
          },
        };
      },
    }),
);

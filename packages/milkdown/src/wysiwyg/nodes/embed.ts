import { activeElementFor } from '../editor-dom.js';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { NodeSelection, TextSelection } from '@milkdown/kit/prose/state';
import { closeHistory } from '@milkdown/kit/prose/history';
import type { EditorView, NodeView } from '@milkdown/kit/prose/view';
import { $view } from '@milkdown/kit/utils';
import { cherryWysiwygConfigCtx, type CherryWysiwygConfig } from '../config.js';
import { destroyCherryRenderedContent, MERMAID_ALIGNMENT_CLASSES, renderMermaid } from '../diagram-runtime.js';
import { readMermaidLayout } from '../../native-layout.js';
import { sanitizedEngineFragment } from '../html-sanitizer.js';
import {
  createNodeAction,
  readEditableSource,
  selectEditableSource,
  selectSourceOwner,
  previewControlOwnsEvent,
  commitNativeInput,
  isNativeInputCommit,
  syncNativeInputValue,
} from '../node-view-utils.js';
import { readTableChartDescriptor, tableChartDescriptorSource } from '../table-chart-render-engine.js';
import { createRenderErrorReporter, reportRendererError } from '../renderer-cleanup.js';
import { createRenderLifecycle, type RenderRevision } from '../render-lifecycle.js';
import { CHERRY_THEME_CHANGE } from '../theme.js';
import {
  applyFootnoteContext,
  FOOTNOTE_CONTEXT_CHANGE,
  readFootnoteContext,
  withFootnoteDefinitions,
} from '../footnote-context.js';
import {
  cherryDiagramSchema,
  cherryHtmlBlockSchema,
  cherryNativeBlockSchema,
  cherryHtmlInlineSchema,
  cherryMediaSchema,
  cherryEmojiSchema,
} from './node-schemas.js';

function createEmbedView(
  node: ProseNode,
  view: EditorView,
  getPos: () => number | undefined,
  config: CherryWysiwygConfig,
): NodeView {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let visibilityObserver: IntersectionObserver | undefined;
  let renderActivated = false;
  let sourceOpen = false;
  let sourceEditing = false;
  let renderedFootnoteContext: string | undefined;

  let currentNode = node;

  const rendering = createRenderLifecycle((error) => config.onError?.(error, 'render'));
  const dom = document.createElement(node.isInline ? 'span' : 'figure');
  const lifetime = new dom.ownerDocument.defaultView!.AbortController();
  dom.className = `cherry-embed cherry-embed--${node.type.name}`;
  syncDiagramPresentation();
  let previewElement = document.createElement(node.isInline ? 'span' : 'div');
  previewElement.className = 'cherry-embed__preview';
  const controls = document.createElement(node.isInline ? 'span' : 'figcaption');
  controls.className = 'cherry-embed__controls';
  controls.hidden = node.type.name === 'cherry_emoji';
  const nativeBlock = node.type.name === 'cherry_native_block';
  const edit = createNodeAction(
    nativeBlock ? '编辑区块' : '源码',
    nativeBlock ? '编辑整个区块源码' : '在节点内编辑源码',
    toggleSource,
    config.readonly,
    lifetime.signal,
  );
  const sourceToggle = edit;
  edit.setAttribute('aria-expanded', 'false');
  controls.append(edit);
  const sourcePanel = document.createElement(node.isInline ? 'span' : 'pre');
  sourcePanel.className = 'cherry-embed__source';
  sourcePanel.setAttribute('part', 'source');
  sourcePanel.hidden = true;
  const sourceElement = document.createElement('code');
  sourceElement.contentEditable = String(!config.readonly);
  sourceElement.spellcheck = false;
  sourceElement.addEventListener('focus', onSourceFocus, { signal: lifetime.signal });
  sourceElement.addEventListener('input', updateSource, { signal: lifetime.signal });
  sourceElement.addEventListener('blur', handleSourceBlur, { signal: lifetime.signal });
  sourceElement.addEventListener('keydown', selectEditableSource, { signal: lifetime.signal });
  sourcePanel.append(sourceElement);
  dom.append(previewElement, controls, sourcePanel);
  scheduleRender();
  syncSource();
  view.dom.addEventListener(CHERRY_THEME_CHANGE, handleThemeChange, { signal: lifetime.signal });
  if (node.type.name === 'cherry_native_block') {
    view.dom.addEventListener(FOOTNOTE_CONTEXT_CHANGE, handleFootnoteContextChange, {
      signal: lifetime.signal,
    });
  }

  function scheduleRender() {
    if (currentNode.type.name !== 'cherry_diagram' || typeof IntersectionObserver === 'undefined') {
      activateRender();
      return;
    }
    visibilityObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) activateRender();
      },
      { rootMargin: '500px 0px' },
    );
    visibilityObserver.observe(dom);
    dom.addEventListener('pointerdown', activateRender, { once: true, signal: lifetime.signal });
  }

  function activateRender() {
    if (lifetime.signal.aborted || renderActivated) return;
    renderActivated = true;
    visibilityObserver?.disconnect();
    visibilityObserver = undefined;
    dom.removeEventListener('pointerdown', activateRender);
    render();
  }

  function syncSource() {
    syncNativeInputValue(
      sourceElement,
      currentNode.type.name === 'cherry_diagram'
        ? String(currentNode.attrs.value ?? '')
        : String(currentNode.attrs.source ?? ''),
    );
  }

  function onSourceFocus() {
    return selectSourceOwner(view, getPos());
  }

  function toggleSource() {
    const open = !sourceOpen;
    setSourceOpen(open, true);
    if (!open) releaseNodeSelection();
  }

  function releaseNodeSelection() {
    const pos = getPos();
    if (typeof pos !== 'number' || !(view.state.selection instanceof NodeSelection)) return;
    const after = Math.min(pos + currentNode.nodeSize, view.state.doc.content.size);
    view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(after), 1)));
    view.focus();
  }

  function setSourceOpen(open: boolean, focus = false) {
    if (open !== sourceOpen) view.dispatch(closeHistory(view.state.tr));
    sourceOpen = open;
    sourceEditing = open;
    sourcePanel.hidden = !open;
    dom.classList.toggle('is-source-open', open);
    sourceToggle?.classList.toggle('is-active', open);
    sourceToggle?.setAttribute('aria-expanded', String(open));
    if (open) {
      document.addEventListener('pointerdown', closeSourceOnOutsidePointer, {
        capture: true,
        signal: lifetime.signal,
      });
      if (focus) sourceElement.focus();
    } else {
      closeSourceListener();
    }
  }

  function closeSourceOnOutsidePointer(event: PointerEvent) {
    const path = event.composedPath();
    const origin = path[0];
    if (path.includes(dom)) return;
    // Disclosure and node-action buttons are editor controls. Their
    // mousedown intentionally does not take focus, but the pointer still
    // bubbles through document capture. Do not interpret expanding a sibling
    // Detail/Panel as an explicit request to close this source editor.
    if (
      origin instanceof Element &&
      origin.closest('.cherry-compound-item__disclosure, .cherry-compound__kind, .cherry-node-actions')
    ) {
      return;
    }
    setSourceOpen(false);
  }

  function closeSourceListener() {
    document.removeEventListener('pointerdown', closeSourceOnOutsidePointer, true);
  }

  function syncDiagramPresentation() {
    dom.classList.remove(...MERMAID_ALIGNMENT_CLASSES);
    dom.style.removeProperty('width');
    dom.style.removeProperty('height');
    dom.style.removeProperty('--cherry-milkdown-mermaid-height');
    dom.toggleAttribute(
      'data-echarts',
      currentNode.type.name === 'cherry_diagram' &&
        currentNode.attrs.diagramType === 'echarts' &&
        Boolean(config.renderers?.echarts),
    );
    if (currentNode.type.name !== 'cherry_diagram' || currentNode.attrs.diagramType !== 'mermaid') {
      dom.removeAttribute('data-type');
      return;
    }
    dom.dataset.type = 'mermaid';
    const layout = readMermaidLayout(String(currentNode.attrs.source ?? ''));
    if (layout.width) dom.style.width = layout.width;
    if (layout.height) dom.style.setProperty('--cherry-milkdown-mermaid-height', layout.height);
    if (layout.alignment) dom.classList.add(`cherry-mermaid-align-${layout.alignment}`);
  }

  function handleThemeChange() {
    if (currentNode.type.name === 'cherry_diagram' && currentNode.attrs.diagramType === 'mermaid' && renderActivated) {
      render();
    }
  }

  function handleFootnoteContextChange() {
    if (
      currentNode.attrs.source?.includes('[^') &&
      renderedFootnoteContext !== readFootnoteContext(view.state.doc).signature
    ) {
      render();
    }
  }

  function updateSource() {
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const value = readEditableSource(sourceElement);
    const attrs = { ...currentNode.attrs };
    if (currentNode.type.name === 'cherry_diagram') {
      attrs.value = value;
      const lines = String(attrs.source).split(/\r?\n/);
      attrs.source = `${lines[0]}\n${value}\n${lines.at(-1)}`;
    } else attrs.source = value;
    commitNativeInput(sourceElement, () => {
      view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, attrs));
    });
    // Updating an atom's attributes can make the browser blur a contenteditable
    // inside its NodeView even though the user is still typing there. Restore
    // that same editing owner without changing the document selection.
    if (sourceEditing && activeElementFor(dom) !== sourceElement) {
      sourceElement.focus({ preventScroll: true });
    }
    queueMicrotask(() => {
      if (!lifetime.signal.aborted && sourceEditing && activeElementFor(dom) !== sourceElement) {
        sourceElement.focus({ preventScroll: true });
      }
    });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      if (renderActivated || currentNode.type.name !== 'cherry_diagram') render();
    }, config.debounce);
  }

  function flushSourceRender() {
    if (timer) clearTimeout(timer);
    timer = undefined;
    if (renderActivated || currentNode.type.name !== 'cherry_diagram') render();
  }

  function handleSourceBlur() {
    // Blur is not a close command.  ProseMirror and browser controls can move
    // focus briefly while applying a transaction; the explicit outside
    // pointer listener is the only path that closes the source panel.
    if (isNativeInputCommit(sourceElement)) return;
    sourceEditing = false;
    flushSourceRender();
  }

  function render() {
    const revision = rendering.begin();
    if (currentNode.type.name === 'cherry_emoji') {
      revision.commit(() => {
        try {
          previewElement.replaceChildren(
            sanitizedEngineFragment(config.engine.makeHtml(String(currentNode.attrs.source)), true),
          );
        } catch {
          previewElement.textContent = String(currentNode.attrs.source);
        }
      }, false);
      return;
    }
    const media = currentNode.type.name === 'cherry_media';
    if (media || currentNode.type.name.startsWith('cherry_html')) {
      revision.commit(() => {
        const source = String(currentNode.attrs.source);
        try {
          destroyCherryRenderedContent(config.engine, previewElement);
          const fragment = sanitizedEngineFragment(config.engine.makeHtml(source), currentNode.isInline, true);
          if (media) {
            const player = fragment.querySelector<HTMLMediaElement>('audio[src], video[src]');
            if (!player) {
              previewElement.textContent = source;
              return;
            }
            player.setAttribute('preload', 'none');
            revision.addCleanup(() => {
              if (!player.paused) player.pause();
            });
            previewElement.replaceChildren(player);
          } else {
            previewElement.replaceChildren(fragment);
          }
        } catch {
          previewElement.textContent = source;
        }
      }, media);
      return;
    }
    if (currentNode.type.name === 'cherry_native_block') {
      renderNativeBlock(revision);
      return;
    }
    const diagramType = String(currentNode.attrs.diagramType);
    const renderer =
      config.renderers?.[diagramType] ??
      (diagramType === 'mermaid'
        ? ({ source, signal, container }: { source: string; signal?: AbortSignal; container: HTMLElement }) =>
            renderMermaid(source, signal, container)
        : undefined);
    if (!renderer) {
      revision.commit(() => {
        previewElement.textContent = `${diagramType} · 请配置 renderers.${diagramType}`;
      }, false);
      return;
    }
    const container = previewElement.cloneNode(false) as HTMLElement;
    delete container.dataset.renderError;
    container.removeAttribute('role');
    const staging = createStaging(container);
    revision.addCleanup(() => staging.remove());
    const source = String(currentNode.attrs.value);
    void revision.settle(
      Promise.resolve().then(() => {
        if (!revision.current()) return;
        mountStaging(staging);
        return renderer({
          container,
          engine: config.engine,
          syntax: diagramType,
          source,
          signal: revision.signal,
          onError: createRenderErrorReporter(revision.signal, (error) => config.onError?.(error, 'render')),
        });
      }),
      {
        prepare: (result) => {
          if (typeof result === 'string') container.replaceChildren(sanitizedEngineFragment(result));
        },
        commit: () => {
          previewElement.replaceWith(container);
          previewElement = container;
          staging.remove();
        },
        failure: (error) => {
          previewElement.dataset.renderError = 'true';
          previewElement.querySelector('[role="alert"]')?.remove();
          const status = document.createElement('p');
          status.setAttribute('role', 'alert');
          status.textContent = '图表暂时无法渲染，请检查源码。';
          previewElement.append(status);
          reportRendererError(error, (cause) => config.onError?.(cause, 'render'));
        },
      },
    );
  }

  /** Stage outside flow in the same theme/width; never modify consumer container styles. */
  function createStaging(container: HTMLElement) {
    const staging = document.createElement('div');
    staging.dataset.renderPending = '';
    staging.setAttribute('aria-hidden', 'true');
    staging.append(container);
    return staging;
  }

  function mountStaging(staging: HTMLElement) {
    Object.assign(staging.style, {
      position: 'absolute',
      visibility: 'hidden',
      pointerEvents: 'none',
      top: '0',
      left: '0',
      width: `${previewElement.getBoundingClientRect().width}px`,
    });
    (dom.closest('.cherry-milkdown') ?? dom).append(staging);
  }

  function renderNativeBlock(revision: RenderRevision) {
    const renderer = config.renderers?.tableChart;
    const container = previewElement.cloneNode(false) as HTMLElement;
    try {
      const context = readFootnoteContext(view.state.doc);
      const html = (config.nativeEngine ?? config.engine).makeHtml(
        withFootnoteDefinitions(String(currentNode.attrs.source), context.labels),
      );
      const fragment = sanitizedEngineFragment(html);
      applyFootnoteContext(fragment, context);
      renderedFootnoteContext = context.signature;
      container.replaceChildren(fragment);
    } catch {
      container.textContent = String(currentNode.attrs.source);
    }
    const mounts = Array.from(container.querySelectorAll<HTMLElement>('[data-cherry-milkdown-table-chart]'));
    if (!renderer || mounts.length === 0) {
      revision.commit(() => {
        destroyCherryRenderedContent(config.engine, previewElement);
        previewElement.replaceWith(container);
        previewElement = container;
      }, false);
      return;
    }

    const staging = createStaging(container);
    revision.addCleanup(() => staging.remove());
    void revision.settle(
      Promise.resolve().then(() => {
        if (!revision.current()) return;
        // NodeView construction precedes DOM insertion. Measure staging only
        // after the view is mounted, just like fenced renderer previews.
        mountStaging(staging);
        return Promise.all(
          mounts.map(async (mount) => {
            const descriptor = readTableChartDescriptor(mount);
            if (!descriptor) throw new TypeError('Invalid Cherry table-chart descriptor.');
            const result = await renderer({
              container: mount,
              engine: config.engine,
              source: tableChartDescriptorSource(descriptor),
              syntax: descriptor.type,
              signal: revision.signal,
              onError: createRenderErrorReporter(revision.signal, (error) => config.onError?.(error, 'render')),
            });
            if (typeof result === 'string' && !revision.signal.aborted) {
              mount.replaceChildren(sanitizedEngineFragment(result));
            }
            if (typeof result === 'function') revision.addCleanup(result);
          }),
        ).then(() => undefined);
      }),
      {
        commit: () => {
          destroyCherryRenderedContent(config.engine, previewElement);
          previewElement.replaceWith(container);
          previewElement = container;
          staging.remove();
        },
        failure: (error) => {
          previewElement.dataset.renderError = 'true';
          reportRendererError(error, (cause) => config.onError?.(cause, 'render'));
        },
      },
    );
  }

  return {
    dom,
    update(node: ProseNode) {
      if (node.type !== currentNode.type) return false;
      const contentChanged =
        node.type.name === 'cherry_diagram'
          ? node.attrs.value !== currentNode.attrs.value || node.attrs.diagramType !== currentNode.attrs.diagramType
          : node.attrs.source !== currentNode.attrs.source;
      currentNode = node;
      syncDiagramPresentation();
      const incomingSource = contentChanged && !isNativeInputCommit(sourceElement);
      syncSource();
      if (
        contentChanged &&
        (renderActivated || node.type.name !== 'cherry_diagram') &&
        (incomingSource || activeElementFor(dom) !== sourceElement)
      ) {
        flushSourceRender();
      }
      return true;
    },
    selectNode() {
      dom.classList.add('is-selected');
    },
    deselectNode() {
      dom.classList.remove('is-selected');
      // NodeSelection changes are not an explicit request to close the source
      // editor.  A transaction from a sibling Detail/Panel (or a source input)
      // can briefly deselect this NodeView while the same editor is still open.
      // Closing here races with ProseMirror's update and makes the source appear
      // to disappear at random.
    },
    stopEvent(event: Event) {
      const nativePreview =
        (currentNode.type.name === 'cherry_native_block' ||
          currentNode.type.name === 'cherry_media' ||
          currentNode.type.name.startsWith('cherry_html') ||
          previewControlOwnsEvent(previewElement, event)) &&
        previewElement.contains(event.target as Node);
      // A previous whole-node selection must end before the browser starts a
      // native preview gesture. Otherwise ProseMirror keeps its hidden node
      // selection and collapses the text range created by the user's drag.
      if (nativePreview && event.type === 'mousedown' && (event as MouseEvent).button === 0) releaseNodeSelection();
      return (
        // Native previews and renderer controls own their browser gestures.
        // Keep their pointer and keyboard events instead of letting
        // ProseMirror turn the first drag into a NodeSelection.
        nativePreview ||
        sourcePanel.contains(event.target as Node) ||
        Boolean((event.target as HTMLElement).closest('.cherry-embed__controls'))
      );
    },
    ignoreMutation() {
      return true;
    },
    destroy() {
      if (lifetime.signal.aborted) return;
      lifetime.abort();

      rendering.destroy();

      visibilityObserver?.disconnect();

      if (timer) clearTimeout(timer);
      destroyCherryRenderedContent(config.engine, previewElement);
    },
  };
}

function embedView(schema: typeof cherryDiagramSchema) {
  return $view(
    schema.node,
    (ctx) => (node, view, getPos) => createEmbedView(node, view, getPos, ctx.get(cherryWysiwygConfigCtx.key)),
  );
}

export const cherryDiagramView = embedView(cherryDiagramSchema);
export const cherryHtmlBlockView = embedView(cherryHtmlBlockSchema);
export const cherryNativeBlockView = embedView(cherryNativeBlockSchema);
export const cherryHtmlInlineView = embedView(cherryHtmlInlineSchema);
export const cherryMediaView = embedView(cherryMediaSchema);
export const cherryEmojiView = embedView(cherryEmojiSchema);

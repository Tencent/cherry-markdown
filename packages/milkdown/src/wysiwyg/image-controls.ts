import { closeHistory } from '@milkdown/kit/prose/history';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { NodeSelection, Plugin } from '@milkdown/kit/prose/state';
import { $prose } from '@milkdown/kit/utils';
import { isValidScheme } from '#engine';
import { imageAltText, imageLayoutState, replaceImageAltText, updateImageLayout } from '../native-layout.js';
import { cherryWysiwygConfigCtx } from './config.js';
import {
  createContextButton,
  createContextFrame,
  placeContextBubble,
  contextOverlayHost,
  revealContextLayer,
  preserveContextSelection,
  setupContextBubble,
  watchContextLayout,
} from './contextual-ui.js';

interface ResizeSession {
  doc: ProseNode;
  position: number;
  pointerId: number;
  originalWidth: string;
  originalHeight: string;
  target: HTMLImageElement;
  handle: string;
  startX: number;
  startY: number;
  width: number;
  height: number;
  nextWidth: number;
  nextHeight: number;
}

interface ImageAction {
  button: HTMLButtonElement;
  value: string;
}

function validImageSource(source: string) {
  return Boolean(source) && (isValidScheme(source) || /^data:image\/[a-z0-9.+-]+[;,]/i.test(source));
}

function action(document: Document, label: string, value: string, icon: string): ImageAction {
  const { button } = createContextButton(document, {
    label,
    icon,
    className: 'img-tool-button',
    contentClassName: 'img-tool-icon',
  });
  button.dataset.imageAction = value;
  return { button, value };
}

/** One editor-local image controller. It never reads PreviewerBubble state. */
export const cherryImageControls = $prose((ctx) => {
  const config = ctx.get(cherryWysiwygConfigCtx.key);
  return new Plugin({
    view: (view) => {
      if (config.readonly) return {};
      const document = view.dom.ownerDocument;
      const lifetime = new document.defaultView!.AbortController();
      const host = view.dom.closest('.cherry-milkdown') ?? document.body;
      const frame = document.createElement('div');
      frame.className = 'cherry-previewer-img-size-handler cherry-milkdown-image-frame';
      frame.hidden = true;
      frame.setAttribute('aria-hidden', 'true');
      const handleNames = [
        'leftTop',
        'middleTop',
        'rightTop',
        'leftMiddle',
        'rightMiddle',
        'leftBottom',
        'middleBottom',
        'rightBottom',
      ];
      handleNames.forEach((name) => {
        const handle = document.createElement('span');
        handle.className = `cherry-previewer-img-size-handler__points cherry-previewer-img-size-handler__points-${name} cherry-milkdown-image-frame__handle is-${name}`;
        handle.dataset.resizeHandle = name;
        frame.append(handle);
      });

      const toolbar = document.createElement('div');
      toolbar.className = 'cherry-bubble cherry-previewer-img-tool-handler cherry-milkdown-image-controls';
      setupContextBubble(toolbar, '图片设置');
      const decorationActions = [
        action(document, '边框', 'border', 'ch-icon-imgDecoBorder'),
        action(document, '阴影', 'shadow', 'ch-icon-imgDecoShadow'),
        action(document, '圆角', 'radius', 'ch-icon-imgDecoRadius'),
      ];
      const alignmentActions = [
        action(document, '左对齐', 'left', 'ch-icon-imgAlignLeft'),
        action(document, '居中', 'center', 'ch-icon-imgAlignCenter'),
        action(document, '右对齐', 'right', 'ch-icon-imgAlignRight'),
        action(document, '浮动左对齐', 'float-left', 'ch-icon-imgAlignFloatLeft'),
        action(document, '浮动右对齐', 'float-right', 'ch-icon-imgAlignFloatRight'),
      ];
      const editAction = action(document, '编辑图片', 'source', 'ch-icon-edit');
      const actions = [...decorationActions, ...alignmentActions, editAction];
      const group = (items: ImageAction[]) => {
        const element = document.createElement('div');
        element.className = 'img-tool-group';
        element.append(...items.map(({ button }) => button));
        return element;
      };
      const divider = () => {
        const element = document.createElement('div');
        element.className = 'img-tool-divider';
        return element;
      };
      toolbar.append(group(decorationActions), divider(), group(alignmentActions), divider(), group([editAction]));

      const form = document.createElement('form');
      form.className = 'cherry-milkdown-context-form cherry-milkdown-image-source';
      form.setAttribute('part', 'image-form');
      form.hidden = true;
      form.setAttribute('role', 'dialog');
      form.setAttribute('aria-label', '编辑图片');
      const altLabel = document.createElement('label');
      altLabel.textContent = '替代文本';
      const alt = document.createElement('input');
      alt.className = 'cherry-milkdown-context-form__input';
      alt.name = 'alt';
      alt.placeholder = '替代文本';
      alt.setAttribute('aria-label', '图片替代文本');
      altLabel.append(alt);
      const sourceLabel = document.createElement('label');
      sourceLabel.textContent = '图片地址';
      const sourceRow = document.createElement('span');
      sourceRow.className = 'cherry-milkdown-image-source__row';
      const source = document.createElement('input');
      source.className = 'cherry-milkdown-context-form__input';
      source.name = 'source';
      source.placeholder = '图片地址';
      source.setAttribute('aria-label', '图片地址');
      sourceRow.append(source);
      const choose = document.createElement('button');
      choose.type = 'button';
      choose.className = 'cherry-toolbar-button';
      choose.textContent = '选择图片';
      choose.hidden = !config.fileUpload;
      sourceRow.append(choose);
      sourceLabel.append(sourceRow);
      const file = document.createElement('input');
      file.type = 'file';
      file.accept = 'image/*';
      file.hidden = true;
      file.tabIndex = -1;
      const uploadStatus = document.createElement('div');
      uploadStatus.className = 'cherry-milkdown-image-source__status';
      uploadStatus.setAttribute('role', 'status');
      uploadStatus.setAttribute('aria-live', 'polite');
      uploadStatus.hidden = true;
      const formActions = document.createElement('div');
      formActions.className = 'cherry-milkdown-image-source__actions';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'cherry-toolbar-button';
      cancel.textContent = '取消';
      const save = document.createElement('button');
      save.type = 'submit';
      save.className = 'cherry-toolbar-button is-primary';
      save.textContent = '保存';
      formActions.append(cancel, save);
      form.append(altLabel, sourceLabel, uploadStatus, formActions, file);
      contextOverlayHost(host).append(frame, toolbar, form);

      let activePosition = -1;
      let activeTarget: HTMLImageElement | undefined;
      let targetLifetime: AbortController | undefined;
      let sourceOpen = false;
      let resize: ResizeSession | undefined;
      let layoutTransitionPending = false;
      let uploadSession = 0;
      let uploadController: AbortController | undefined;
      let targetObserver: ResizeObserver | undefined;

      const activeNode = () => (activePosition >= 0 ? view.state.doc.nodeAt(activePosition) : undefined);
      const syncActions = () => {
        const node = activeNode();
        const state = imageLayoutState(String(node?.attrs.alt ?? ''));
        actions.forEach(({ button, value }) => {
          let active = state.alignment === value;
          if (value === 'source') active = sourceOpen;
          else if (value === 'border' || value === 'shadow' || value === 'radius') active = state[value];
          button.classList.toggle('active', active);
          button.classList.toggle('is-active', active);
          if (value === 'source') button.setAttribute('aria-expanded', String(sourceOpen));
          else button.setAttribute('aria-pressed', String(active));
        });
      };
      const releaseTarget = () => {
        layoutTransitionPending = false;
        targetLifetime?.abort();
        targetLifetime = undefined;
        targetObserver?.disconnect();
      };
      const setActiveTarget = (target: HTMLImageElement | undefined) => {
        if (target === activeTarget) return;
        releaseTarget();
        activeTarget = target;
        if (!target) return;
        targetLifetime = new document.defaultView!.AbortController();
        target.addEventListener('transitionrun', trackTransitionPosition, { signal: targetLifetime.signal });
        target.addEventListener('transitionend', schedulePlace, { signal: targetLifetime.signal });
        target.addEventListener('transitioncancel', schedulePlace, { signal: targetLifetime.signal });
        if (typeof ResizeObserver !== 'undefined') {
          targetObserver ??= new ResizeObserver(schedulePlace);
          targetObserver.observe(target);
        }
      };
      const cancelResize = () => {
        if (!resize) return;
        const { target, originalWidth, originalHeight, doc, position } = resize;
        resize = undefined;
        // A replaced NodeView may reuse the same DOM with fresh presentation.
        if (
          doc !== view.state.doc &&
          (position >= view.state.doc.content.size || view.state.doc.nodeAt(position) !== doc.nodeAt(position))
        )
          return;
        target.style.width = originalWidth;
        target.style.height = originalHeight;
      };
      const hide = () => {
        uploadSession += 1;
        uploadController?.abort();
        uploadController = undefined;
        placementFrame.cancel();
        releaseTarget();
        activePosition = -1;
        activeTarget = undefined;
        sourceOpen = false;
        cancelResize();
        frame.hidden = true;
        toolbar.hidden = true;
        form.hidden = true;
        syncActions();
      };
      const place = () => {
        if (!activeTarget?.isConnected || layoutTransitionPending) return;
        if (sourceOpen) return placeForm();
        // Resolve the transaction's styles before inspecting native transitions.
        const rect = activeTarget.getBoundingClientRect();
        if (!resize && activeTarget.getAnimations().some((animation) => animation.playState === 'running')) {
          frame.hidden = true;
          toolbar.hidden = true;
          return;
        }
        revealContextLayer(frame);
        const viewportWidth = document.documentElement.clientWidth;
        const viewportHeight = document.documentElement.clientHeight;
        if (rect.bottom <= 0 || rect.top >= viewportHeight || rect.right <= 0 || rect.left >= viewportWidth) {
          frame.hidden = true;
          toolbar.hidden = true;
          return;
        }
        frame.hidden = false;
        toolbar.hidden = false;
        Object.assign(frame.style, {
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
        });
        placeContextBubble(toolbar, rect, { bounds: 'both' });
      };
      const placementFrame = createContextFrame(() => {
        layoutTransitionPending = false;
        place();
      });
      function schedulePlace() {
        placementFrame.schedule();
      }
      function trackTransitionPosition() {
        if (!activeTarget) return;
        // Hide stale handles until the committed styles are sampled on the
        // existing placement frame. Native transition end/cancel schedules the
        // final placement; no separate polling loop or stable-frame count.
        layoutTransitionPending = true;
        frame.hidden = true;
        toolbar.hidden = true;
        schedulePlace();
      }
      const update = () => {
        if (!(view.state.selection instanceof NodeSelection) || view.state.selection.node.type.name !== 'image') {
          hide();
          return;
        }
        activePosition = view.state.selection.from;
        const dom = view.nodeDOM(activePosition);
        if (dom instanceof HTMLImageElement) setActiveTarget(dom);
        else if (dom instanceof Element) setActiveTarget(dom.querySelector('img') ?? undefined);
        else setActiveTarget(undefined);
        if (!activeTarget) return hide();
        if (
          resize &&
          (resize.doc !== view.state.doc || resize.position !== activePosition || resize.target !== activeTarget)
        ) {
          cancelResize();
        }
        syncActions();
        if (!sourceOpen) schedulePlace();
      };
      const commitLayout = (change: { type?: string; width?: number; height?: number }) => {
        const node = activeNode();
        if (node?.type.name !== 'image') return;
        const alt = updateImageLayout(String(node.attrs.alt ?? ''), change);
        if (alt === node.attrs.alt) return;
        const transaction = closeHistory(
          view.state.tr.setNodeMarkup(activePosition, undefined, { ...node.attrs, alt }),
        );
        view.dispatch(transaction.setSelection(NodeSelection.create(transaction.doc, activePosition)));
        view.focus();
      };
      function placeForm() {
        if (!activeTarget) return;
        revealContextLayer(form);
        const rect = activeTarget.getBoundingClientRect();
        const width = Math.min(480, document.documentElement.clientWidth - 16);
        form.style.width = `${width}px`;
        form.style.left = `${Math.max(8, Math.min(rect.left, document.documentElement.clientWidth - width - 8))}px`;
        form.style.top = `${Math.min(document.documentElement.clientHeight - form.offsetHeight - 8, rect.bottom + 8)}px`;
      }
      const openSource = () => {
        const node = activeNode();
        if (!node || !activeTarget) return;
        sourceOpen = true;
        frame.hidden = true;
        toolbar.hidden = true;
        alt.value = imageAltText(String(node.attrs.alt ?? ''));
        source.value = String(node.attrs.src ?? '');
        uploadStatus.hidden = true;
        uploadStatus.textContent = '';
        choose.disabled = false;
        save.disabled = false;
        form.hidden = false;
        placeForm();
        syncActions();
        source.focus({ preventScroll: true });
      };
      const closeSource = (restore = true) => {
        uploadSession += 1;
        uploadController?.abort();
        uploadController = undefined;
        sourceOpen = false;
        form.hidden = true;
        file.value = '';
        uploadStatus.hidden = true;
        uploadStatus.textContent = '';
        choose.disabled = false;
        save.disabled = false;
        syncActions();
        if (restore) {
          view.focus();
          schedulePlace();
        }
      };
      const onAction = (event: MouseEvent) => {
        event.preventDefault();
        const value = (event.currentTarget as HTMLButtonElement).dataset.imageAction;
        if (value === 'source') openSource();
        else if (value) {
          const state = imageLayoutState(String(activeNode()?.attrs.alt ?? ''));
          const type = state.alignment === value ? 'clear-align' : value;
          if (['left', 'center', 'right', 'float-left', 'float-right', 'clear-align'].includes(type)) {
            trackTransitionPosition();
          }
          commitLayout({ type });
        }
      };
      const onSubmit = (event: SubmitEvent) => {
        event.preventDefault();
        const node = activeNode();
        if (node?.type.name !== 'image') return;
        if (!validImageSource(source.value.trim())) {
          uploadStatus.hidden = false;
          uploadStatus.textContent = '请输入有效的图片地址。';
          source.focus();
          return;
        }
        const nextAlt = replaceImageAltText(String(node.attrs.alt ?? ''), alt.value);
        const src = source.value.trim();
        if (nextAlt === node.attrs.alt && src === node.attrs.src) return closeSource();
        const transaction = view.state.tr.setNodeMarkup(activePosition, undefined, {
          ...node.attrs,
          alt: nextAlt,
          src,
          reference: src === node.attrs.src ? node.attrs.reference : '',
        });
        view.dispatch(transaction.setSelection(NodeSelection.create(transaction.doc, activePosition)));
        closeSource();
      };
      const onCancel = () => closeSource();
      const chooseImage = () => file.click();
      const onFileChange = async () => {
        const selected = file.files?.[0];
        file.value = '';
        if (!selected || !config.fileUpload || !sourceOpen) return;
        uploadSession += 1;
        uploadController?.abort();
        const controller = new document.defaultView!.AbortController();
        uploadController = controller;
        const session = uploadSession;
        const position = activePosition;
        const current = () =>
          !controller.signal.aborted &&
          !lifetime.signal.aborted &&
          sourceOpen &&
          session === uploadSession &&
          position === activePosition;
        choose.disabled = true;
        save.disabled = true;
        uploadStatus.hidden = false;
        uploadStatus.textContent = `正在上传 ${selected.name}`;
        try {
          const url = await config.fileUpload(selected, { signal: controller.signal });
          if (!current()) return;
          if (typeof url !== 'string' || !validImageSource(url.trim()))
            throw new TypeError('Expected a valid image URL.');
          if (activeNode()?.type.name !== 'image') return;
          source.value = url.trim();
          if (!alt.value.trim()) alt.value = selected.name.replace(/\.[^.]+$/, '');
          uploadStatus.textContent = '图片上传完成，保存后生效。';
        } catch {
          if (current()) uploadStatus.textContent = '图片上传失败，请重试。';
        } finally {
          if (uploadController === controller) {
            uploadController = undefined;
            choose.disabled = false;
            save.disabled = false;
          }
        }
      };
      const beginResize = (event: PointerEvent) => {
        const target = event.target instanceof HTMLElement ? event.target : null;
        const handle = target?.dataset.resizeHandle;
        if (!handle || !activeTarget || resize || event.button !== 0) return;
        const { width, height } = activeTarget.getBoundingClientRect();
        if (!width || !height) return;
        event.preventDefault();
        resize = {
          doc: view.state.doc,
          position: activePosition,
          pointerId: event.pointerId,
          originalWidth: activeTarget.style.width,
          originalHeight: activeTarget.style.height,
          target: activeTarget,
          handle,
          startX: event.clientX,
          startY: event.clientY,
          width,
          height,
          nextWidth: width,
          nextHeight: height,
        };
        target.setPointerCapture(event.pointerId);
      };
      const moveResize = (event: PointerEvent) => {
        if (!resize || event.pointerId !== resize.pointerId) return;
        event.preventDefault();
        const { width, height, handle, startX, startY, target } = resize;
        const dx = (event.clientX - startX) * (handle.startsWith('left') ? -1 : 1);
        const dy = (event.clientY - startY) * (handle.endsWith('Top') ? -1 : 1);
        const scale = Math.max(
          1 / Math.min(width, height),
          1 + (handle.startsWith('middle') ? dy / height : dx / width),
        );
        resize.nextWidth = width * scale;
        resize.nextHeight = height * scale;
        target.style.width = resize.nextWidth + 'px';
        target.style.height = resize.nextHeight + 'px';
        place();
      };
      const finishResize = (event: PointerEvent) => {
        if (!resize || event.pointerId !== resize.pointerId) return;
        const { doc, target, position, width, height, nextWidth, nextHeight } = resize;
        if (
          event.type !== 'pointerup' ||
          doc !== view.state.doc ||
          position !== activePosition ||
          target !== activeTarget ||
          !target.isConnected ||
          (Math.round(width) === Math.round(nextWidth) && Math.round(height) === Math.round(nextHeight))
        ) {
          cancelResize();
          schedulePlace();
          return;
        }
        resize = undefined;
        commitLayout({ width: nextWidth, height: nextHeight });
      };
      const onOutside = (event: PointerEvent) => {
        const path = event.composedPath();
        if (path.includes(frame) || path.includes(toolbar) || path.includes(form)) return;
        if (activeTarget && path.includes(activeTarget)) return;
        if (sourceOpen) closeSource(false);
      };
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        if (resize) {
          cancelResize();
          schedulePlace();
        } else if (sourceOpen) closeSource();
        else hide();
      };
      const onViewportChange = () => {
        if (sourceOpen) closeSource(false);
        schedulePlace();
      };

      toolbar.addEventListener('pointerdown', preserveContextSelection, { signal: lifetime.signal });
      actions.forEach(({ button }) => button.addEventListener('click', onAction, { signal: lifetime.signal }));
      frame.addEventListener('pointerdown', beginResize, { signal: lifetime.signal });
      document.addEventListener('pointermove', moveResize, { capture: true, signal: lifetime.signal });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
        document.addEventListener(type, finishResize, { capture: true, signal: lifetime.signal });
      }
      document.defaultView!.addEventListener('blur', cancelResize, { signal: lifetime.signal });
      document.addEventListener('pointerdown', onOutside, { capture: true, signal: lifetime.signal });
      document.addEventListener('keydown', onKeyDown, { capture: true, signal: lifetime.signal });
      const releaseLayout = watchContextLayout(host, {
        controls: [frame, toolbar, form],
        anchor: () => (activeTarget?.isConnected ? activeTarget.getBoundingClientRect() : undefined),
        scroll: onViewportChange,
        layout: place,
      });
      form.addEventListener('submit', onSubmit, { signal: lifetime.signal });
      cancel.addEventListener('click', onCancel, { signal: lifetime.signal });
      choose.addEventListener('click', chooseImage, { signal: lifetime.signal });
      file.addEventListener('change', onFileChange, { signal: lifetime.signal });

      return {
        update,
        destroy: () => {
          cancelResize();
          lifetime.abort();
          uploadSession += 1;
          uploadController?.abort();
          uploadController = undefined;
          placementFrame.cancel();
          releaseTarget();
          targetObserver?.disconnect();

          releaseLayout();

          frame.remove();
          toolbar.remove();
          form.remove();
        },
      };
    },
  });
});

interface ContextButtonOptions {
  label: string;
  text?: string;
  icon?: string;
  className?: string;
  contentClassName?: string;
}

interface ContextPlacementOptions {
  gap?: number;
  /** Preserve each control's existing vertical overflow policy. */
  bounds?: 'none' | 'bottom' | 'both';
  arrow?: HTMLElement;
}

/** Shared geometry only: callers still own visibility and selection policy. */
export function placeContextBubble(
  bubble: HTMLElement,
  rect: Pick<DOMRect, 'left' | 'top' | 'bottom' | 'width'>,
  { gap = 8, bounds = 'none', arrow }: ContextPlacementOptions = {},
) {
  revealContextLayer(bubble);
  const viewport = bubble.ownerDocument.documentElement;
  const width = bubble.offsetWidth;
  const height = bubble.offsetHeight;
  const above = rect.top - height - gap >= 8;
  const left = Math.max(8, Math.min(viewport.clientWidth - width - 8, rect.left + rect.width / 2 - width / 2));
  let top = above ? rect.top - height - gap : rect.bottom + gap;
  if (bounds === 'both') top = Math.max(8, Math.min(viewport.clientHeight - height - 8, top));
  else if (bounds === 'bottom' && !above) top = Math.min(viewport.clientHeight - height - 8, top);
  if (arrow) {
    bubble.classList.toggle('is-below', !above);
    arrow.className = above ? 'cherry-bubble-bottom' : 'cherry-bubble-top';
  }
  bubble.style.left = `${left}px`;
  bubble.style.top = `${top}px`;
}

/** Pointer controls must not take the document selection before their command. */
export function preserveContextSelection(event: Event) {
  event.preventDefault();
}

type ContextAnchor = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

interface ContextLayout {
  controls: readonly HTMLElement[];
  /** Read the active viewport anchor only while an owned control is visible. */
  anchor(): ContextAnchor | undefined;
  /** A viewport resize or lost anchor can invalidate layout without a measurement. */
  layout(rect?: ContextAnchor): void;
  scroll(): void;
}

interface ContextScope {
  layer: HTMLDivElement;
  subscribe(layout: ContextLayout): () => void;
}

const contextScopes = new WeakMap<Element, ContextScope>();

/** One top-layer container and one layout subscription per editor, owned by its controls. */
function contextScope(host: Element): ContextScope {
  const existing = contextScopes.get(host);
  if (existing) return existing;
  const document = host.ownerDocument;
  const window = document.defaultView!;
  const layer = document.createElement('div');
  layer.className = 'cherry-milkdown-context-layer';
  layer.setAttribute('popover', 'manual');
  host.append(layer);
  const subscribers = new Set<ContextLayout & { geometry?: string }>();
  let frame: number | undefined;
  const visible = () => [...subscribers].some((listener) => listener.controls.some((control) => !control.hidden));
  const notify = (kind: 'scroll' | 'layout') => [...subscribers].forEach((listener) => listener[kind]());
  const tick = () => {
    frame = undefined;
    if (!host.isConnected || !visible()) {
      subscribers.forEach((listener) => {
        listener.geometry = undefined;
      });
      if (layer.isConnected) layer.togglePopover(false);
      return;
    }
    // Read active anchors before placing controls, so one control's writes
    // cannot invalidate the next control's geometry read in the same frame.
    const changed: { listener: ContextLayout; rect?: ContextAnchor }[] = [];
    for (const listener of subscribers) {
      const controls = listener.controls.filter((control) => !control.hidden);
      const rect = controls.length ? listener.anchor() : undefined;
      const next =
        rect &&
        [
          rect.left,
          rect.top,
          rect.right,
          rect.bottom,
          ...controls.flatMap((control) => [control.offsetWidth, control.offsetHeight]),
        ].join(',');
      if (next !== listener.geometry) {
        listener.geometry = next;
        if (controls.length) changed.push({ listener, rect });
      }
    }
    changed.forEach(({ listener, rect }) => listener.layout(rect));
    if (subscribers.size) frame = window.requestAnimationFrame(tick);
  };
  const schedule = () => {
    if (frame === undefined && subscribers.size) frame = window.requestAnimationFrame(tick);
  };
  const observer = new window.MutationObserver(schedule);
  observer.observe(layer, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
  const onScroll = (event: Event) => {
    const target = event.target as Element | null;
    if (target?.nodeType === 1 && target.closest('.cherry-milkdown-context-form')) return;
    notify('scroll');
  };
  const onWindowScroll = (event: Event) => {
    if (!event.composedPath().includes(host)) onScroll(event);
  };
  const onResize = () => {
    notify('layout');
    schedule();
  };
  host.addEventListener('scroll', onScroll, true);
  window.addEventListener('scroll', onWindowScroll, true);
  window.addEventListener('resize', onResize);
  const scope: ContextScope = {
    layer,
    subscribe(layout) {
      const listener: ContextLayout & { geometry?: string } = { ...layout };
      subscribers.add(listener);
      schedule();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        subscribers.delete(listener);
        if (subscribers.size) return;
        observer.disconnect();
        if (frame !== undefined) window.cancelAnimationFrame(frame);
        host.removeEventListener('scroll', onScroll, true);
        window.removeEventListener('scroll', onWindowScroll, true);
        window.removeEventListener('resize', onResize);
        layer.remove();
        contextScopes.delete(host);
      };
    },
  };
  contextScopes.set(host, scope);
  return scope;
}

/** Controls remain descendants of the editor's Shadow Root, preserving CSS, parts and events. */
export function contextOverlayHost(host: Element): HTMLElement {
  return contextScope(host).layer;
}

export function revealContextLayer(control: HTMLElement) {
  const layer = control.closest<HTMLElement>('.cherry-milkdown-context-layer');
  if (layer?.isConnected) layer.togglePopover(true);
}

/** One per-editor loop tracks active anchors, including movement inside a fixed-size editor. */
export function watchContextLayout(host: Element, layout: ContextLayout) {
  return contextScope(host).subscribe(layout);
}

/** Coalesce positioning work without sharing state between controls or editors. */
export function createContextFrame(update: () => void) {
  let frame: number | undefined;
  const cancel = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  };
  return {
    schedule() {
      cancel();
      frame = requestAnimationFrame(() => {
        frame = undefined;
        update();
      });
    },
    cancel,
  };
}

/** Shared DOM contract for every editor-owned contextual Bubble. */
export function setupContextBubble(element: HTMLElement, label: string) {
  element.classList.add('cherry-milkdown-context-bubble');
  element.hidden = true;
  element.setAttribute('role', 'toolbar');
  element.setAttribute('part', 'toolbar');
  element.setAttribute('aria-label', label);
  return element;
}

export function createContextBubble(document: Document, className: string, label: string) {
  const element = document.createElement('div');
  element.className = `cherry-bubble ${className}`;
  return setupContextBubble(element, label);
}

/** Shared square hit target and inset visual state for Bubble actions. */
export function createContextButton(document: Document, options: ContextButtonOptions) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `cherry-toolbar-button cherry-milkdown-context-button${
    options.className ? ` ${options.className}` : ''
  }`;
  button.title = options.label;
  button.setAttribute('aria-label', options.label);

  const content = document.createElement('span');
  content.className = `cherry-milkdown-context-button__content${
    options.contentClassName ? ` ${options.contentClassName}` : ''
  }${options.icon ? ` ch-icon ${options.icon}` : ''}`;
  content.textContent = options.text ?? '';
  content.setAttribute('aria-hidden', 'true');
  button.append(content);
  return { button, content };
}

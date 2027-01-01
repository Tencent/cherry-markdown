/** Root-sensitive browser APIs belong here; features supply their owned surface. */
function editorRoot(surface: HTMLElement): Document | ShadowRoot {
  const root = surface.getRootNode();
  return root.nodeType === Node.DOCUMENT_FRAGMENT_NODE && 'host' in root ? (root as ShadowRoot) : surface.ownerDocument;
}

export function activeElementFor(surface: HTMLElement) {
  return editorRoot(surface).activeElement;
}

function ownedSelectionRange(surface: HTMLElement, selection: Selection | null): Range | undefined {
  const document = surface.ownerDocument;
  if (!selection?.rangeCount) return;
  const root = editorRoot(surface);
  const composed = 'host' in root ? selection.getComposedRanges?.({ shadowRoots: [root] })[0] : undefined;
  const range = composed ? document.createRange() : selection.getRangeAt(0);
  if (composed) {
    range.setStart(composed.startContainer, composed.startOffset);
    range.setEnd(composed.endContainer, composed.endOffset);
  }
  if (surface.contains(range.startContainer) && surface.contains(range.endContainer)) return range;
}

/** The document range may be retargeted; reject ranges crossing an owned surface. */
export function editorSelectionRange(surface: HTMLElement): Range | undefined {
  return ownedSelectionRange(surface, surface.ownerDocument.getSelection());
}

/** Nested inputs and readonly previews own their native events and commands. */
export function editableSurfaceOwnsNode(surface: HTMLElement, node: Node): boolean {
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return element?.closest('[contenteditable]') === surface;
}

export function selectionBelongsToEditableSurface(surface: HTMLElement, range: Range): boolean {
  return [range.startContainer, range.endContainer].every((node) => editableSurfaceOwnsNode(surface, node));
}

/** Call alongside an owned range; normalized Range endpoints do not preserve direction. */
export function editorSelectionBackward(surface: HTMLElement): boolean {
  return surface.ownerDocument.getSelection()?.direction === 'backward';
}

/** Chrome may clear the range when collapsing between non-editable blocks in Shadow DOM. */
export function preserveSelectionAnchor(selection: Selection): Selection {
  let anchor: { node: Node; offset: number } | undefined;
  return new Proxy(selection, {
    get(target, key) {
      if (key === 'collapse') {
        return (node: Node | null, offset = 0) => {
          target.collapse(node, offset);
          anchor = node && !target.rangeCount ? { node, offset } : undefined;
        };
      }
      if (key === 'extend') {
        return (node: Node, offset = 0) => {
          if (anchor) target.setBaseAndExtent(anchor.node, anchor.offset, node, offset);
          else target.extend(node, offset);
          anchor = undefined;
        };
      }
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** Never return a hit in another editor, an overlay sibling, or the light DOM host. */
export function editorElementFromPoint(surface: HTMLElement, x: number, y: number): Element | null {
  const hit = editorRoot(surface).elementFromPoint?.(x, y);
  return hit && surface.contains(hit) ? hit : null;
}

/** Source editors own native navigation; extending must keep its anchor inside this surface. */
export function selectEditorText(surface: HTMLElement, boundary: 'all' | 'start' | 'end', extend = false): void {
  const selection = surface.ownerDocument.getSelection();
  if (!selection) return;
  const end = boundary === 'start' ? 0 : surface.childNodes.length;
  if (extend && boundary !== 'all') {
    const range = ownedSelectionRange(surface, selection);
    if (range) {
      const backward = selection.direction === 'backward';
      selection.setBaseAndExtent(
        backward ? range.endContainer : range.startContainer,
        backward ? range.endOffset : range.startOffset,
        surface,
        end,
      );
      return;
    }
  }
  selection.setBaseAndExtent(surface, boundary === 'all' ? 0 : end, surface, end);
}

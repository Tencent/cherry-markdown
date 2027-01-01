import { afterEach, expect, it, vi } from 'vite-plus/test';
import {
  activeElementFor,
  editorElementFromPoint,
  editorSelectionBackward,
  editorSelectionRange,
  preserveSelectionAnchor,
  selectEditorText,
  selectionBelongsToEditableSurface,
} from '../src/wysiwyg/editor-dom';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function fixture() {
  const host = document.body.appendChild(document.createElement('div'));
  const root = host.attachShadow({ mode: 'open' });
  const surface = root.appendChild(document.createElement('div'));
  surface.tabIndex = 0;
  surface.textContent = 'abcdef';
  const sibling = root.appendChild(document.createElement('button'));
  sibling.textContent = 'Other control';
  return { host, root, surface, sibling, text: surface.firstChild! };
}

function selectionFor(range: Range, backward = false) {
  const getComposedRanges = vi.fn(() => [range]);
  const selection = {
    rangeCount: 1,
    direction: backward ? 'backward' : 'forward',
    getComposedRanges,
    getRangeAt: vi.fn(() => document.createRange()),
    setBaseAndExtent: vi.fn(),
  };
  vi.spyOn(document, 'getSelection').mockReturnValue(selection as unknown as Selection);
  return selection;
}

it.each([false, true])('reads only the owned composed range and its direction (backward: %s)', (backward) => {
  const { root, surface, text, sibling } = fixture();
  const range = document.createRange();
  range.setStart(text, 2);
  range.setEnd(text, 4);
  const selection = selectionFor(range, backward);
  expect(editorSelectionRange(surface)?.toString()).toBe('cd');
  expect(editorSelectionBackward(surface)).toBe(backward);
  expect(selection.getComposedRanges).toHaveBeenCalledWith({ shadowRoots: [root] });
  expect(selection.getRangeAt).not.toHaveBeenCalled();
  expect(editorSelectionRange(sibling)).toBeUndefined();
});

it('keeps a collapsed caret inside its owner and rejects a selection in another root', () => {
  const { surface, text } = fixture();
  const other = fixture();
  const range = document.createRange();
  range.setStart(text, 3);
  range.collapse(true);
  selectionFor(range);
  expect(editorSelectionRange(surface)?.collapsed).toBe(true);
  expect(editorSelectionRange(other.surface)).toBeUndefined();
});

it('rejects a native range spanning an editor surface and its sibling control', () => {
  const { surface, text, sibling } = fixture();
  const range = document.createRange();
  range.setStart(text, 2);
  range.setEnd(sibling.firstChild!, 2);
  selectionFor(range);
  expect(editorSelectionRange(surface)).toBeUndefined();
});

it('uses the active element of the owning root without borrowing another editor focus', () => {
  const first = fixture();
  const second = fixture();
  first.surface.focus();
  expect(activeElementFor(first.surface)).toBe(first.surface);
  expect(activeElementFor(second.surface)).toBeNull();
  second.sibling.focus();
  expect(activeElementFor(first.surface)).toBeNull();
  expect(activeElementFor(second.surface)).toBe(second.sibling);
});

it('keeps document commands out of native previews and nested source inputs', () => {
  const { surface } = fixture();
  surface.setAttribute('contenteditable', 'true');
  const prose = surface.appendChild(document.createElement('strong'));
  prose.textContent = 'Editable prose';
  const preview = surface.appendChild(document.createElement('figure'));
  preview.setAttribute('contenteditable', 'false');
  preview.textContent = 'Native preview';
  const source = preview.appendChild(document.createElement('code'));
  source.setAttribute('contenteditable', 'true');
  source.textContent = 'Owned source';
  const range = document.createRange();
  range.selectNodeContents(prose);
  expect(selectionBelongsToEditableSurface(surface, range)).toBe(true);
  range.selectNodeContents(preview);
  expect(selectionBelongsToEditableSurface(surface, range)).toBe(false);
  range.selectNodeContents(source);
  expect(selectionBelongsToEditableSurface(surface, range)).toBe(false);
  range.setStart(prose.firstChild!, 0);
  range.setEnd(preview.firstChild!, 3);
  expect(selectionBelongsToEditableSurface(surface, range)).toBe(false);
});

it('uses root-local hit testing and rejects hits outside the owned surface', () => {
  const { root, surface, sibling, host } = fixture();
  const hit = vi.fn<(...args: number[]) => Element | null>().mockReturnValue(surface);
  Object.defineProperty(root, 'elementFromPoint', { configurable: true, value: hit });
  expect(editorElementFromPoint(surface, 10, 20)).toBe(surface);
  expect(hit).toHaveBeenCalledWith(10, 20);
  hit.mockReturnValue(sibling);
  expect(editorElementFromPoint(surface, 10, 20)).toBeNull();
  hit.mockReturnValue(host);
  expect(editorElementFromPoint(surface, 10, 20)).toBeNull();
  Reflect.deleteProperty(root, 'elementFromPoint');
  expect(editorElementFromPoint(surface, 10, 20)).toBeNull();
});

it.each(['all', 'start', 'end'] as const)('writes the %s source selection inside the owned surface', (boundary) => {
  const { surface } = fixture();
  const selection = selectionFor(document.createRange());
  selectEditorText(surface, boundary);
  const end = boundary === 'start' ? 0 : surface.childNodes.length;
  expect(selection.setBaseAndExtent).toHaveBeenCalledExactlyOnceWith(
    surface,
    boundary === 'all' ? 0 : end,
    surface,
    end,
  );
});

it.each([false, true])('extends source navigation from its composed anchor (backward: %s)', (backward) => {
  const { surface, text } = fixture();
  const range = document.createRange();
  range.setStart(text, 2);
  range.setEnd(text, 4);
  const selection = selectionFor(range, backward);
  selectEditorText(surface, 'start', true);
  expect(selection.setBaseAndExtent).toHaveBeenCalledExactlyOnceWith(text, backward ? 4 : 2, surface, 0);
});

it('never extends a source selection from an unrelated control', () => {
  const { surface, sibling } = fixture();
  const range = document.createRange();
  range.selectNodeContents(sibling);
  const selection = selectionFor(range);
  selectEditorText(surface, 'end', true);
  expect(selection.setBaseAndExtent).toHaveBeenCalledExactlyOnceWith(surface, 1, surface, 1);
});

it('handles a document with no available native selection', () => {
  const { surface } = fixture();
  vi.spyOn(document, 'getSelection').mockReturnValue(null);
  expect(editorSelectionRange(surface)).toBeUndefined();
  expect(editorSelectionBackward(surface)).toBe(false);
  expect(() => selectEditorText(surface, 'all')).not.toThrow();
});

it.each([0, 1])('extends the original anchor when collapse leaves %s native ranges', (rangeCount) => {
  const { surface } = fixture();
  const selection = { rangeCount, collapse: vi.fn(), extend: vi.fn(), setBaseAndExtent: vi.fn() };
  const guarded = preserveSelectionAnchor(selection as unknown as Selection);
  guarded.collapse(surface, 0);
  guarded.extend(surface, 1);
  expect(selection.collapse).toHaveBeenCalledExactlyOnceWith(surface, 0);
  if (rangeCount) {
    expect(selection.extend).toHaveBeenCalledExactlyOnceWith(surface, 1);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  } else {
    expect(selection.setBaseAndExtent).toHaveBeenCalledExactlyOnceWith(surface, 0, surface, 1);
    expect(selection.extend).not.toHaveBeenCalled();
  }
});

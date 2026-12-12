import { afterEach, expect, it, vi } from 'vite-plus/test';
import { Schema } from '@milkdown/kit/prose/model';
import { EditorState, NodeSelection, TextSelection, type Transaction } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { nativeBlockSelection, nativeSelectionBetween, syncNativeTextSelection } from '../src/wysiwyg/native-selection';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    atom: { group: 'block', atom: true },
    paragraph: { group: 'block', content: 'text*' },
    text: {},
  },
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function fixture() {
  const host = document.body.appendChild(document.createElement('div'));
  const shadow = host.attachShadow({ mode: 'open' });
  const dom = shadow.appendChild(document.createElement('div'));
  dom.setAttribute('contenteditable', 'true');
  dom.tabIndex = 0;
  dom.innerHTML = '<section contenteditable="false">Preview</section><p>Heading</p>';
  dom.focus();
  const doc = schema.node('doc', null, [schema.node('atom'), schema.node('paragraph', null, schema.text('Heading'))]);
  let state = EditorState.create({ schema, doc, selection: NodeSelection.create(doc, 0) });
  const dispatch = vi.fn((transaction: Transaction) => {
    state = state.apply(transaction);
  });
  const view = {
    dom,
    composing: false,
    get state() {
      return state;
    },
    dispatch,
    posAtDOM: (node: Node, offset: number) => (node === dom ? offset : 2 + offset),
  } as unknown as EditorView;
  const range = document.createRange();
  vi.spyOn(document, 'getSelection').mockReturnValue({
    rangeCount: 1,
    direction: 'forward',
    getComposedRanges: () => [range],
  } as unknown as Selection);
  return { dom, view, range, dispatch };
}

it('uses the visible prose caret when selectionchange has not replaced a prior node selection', () => {
  const { dom, view, range, dispatch } = fixture();
  const text = dom.querySelector('p')!.firstChild!;
  range.setStart(text, 2);
  range.collapse(true);
  syncNativeTextSelection(view);
  expect(view.state.selection).toBeInstanceOf(TextSelection);
  expect(view.state.selection.from).toBe(4);
  expect(dispatch).toHaveBeenCalledTimes(1);
});

it('retains the model node selection when its native bounds still select the same atom', () => {
  const { dom, view, range, dispatch } = fixture();
  range.selectNode(dom.querySelector('section')!);
  syncNativeTextSelection(view);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  expect(dispatch).not.toHaveBeenCalled();
});

it('leaves readonly preview text selection to its native owner', () => {
  const { dom, view, range, dispatch } = fixture();
  range.selectNodeContents(dom.querySelector('section')!);
  syncNativeTextSelection(view);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  expect(dispatch).not.toHaveBeenCalled();
});

it('uses the composed whole-block range rather than already-snapped parser positions', () => {
  const { dom, view, range } = fixture();
  range.selectNode(dom.querySelector('section')!);
  const parsed = schema.node('doc', null, view.state.doc.content);
  const selection = nativeSelectionBetween(view, parsed.resolve(3));
  expect(selection).toBeInstanceOf(NodeSelection);
  expect(selection?.from).toBe(0);
  expect(selection?.to).toBe(1);
  expect(selection?.$from.doc).toBe(parsed);
});

it('leaves prose ranges and changed parsed documents with their existing handlers', () => {
  const { dom, view, range } = fixture();
  const text = dom.querySelector('p')!.firstChild!;
  range.setStart(text, 0);
  range.setEnd(text, 3);
  expect(nativeSelectionBetween(view, view.state.doc.resolve(3))).toBeNull();
  range.selectNode(dom.querySelector('section')!);
  const changed = schema.node('doc', null, [schema.node('paragraph', null, schema.text('Changed'))]);
  expect(nativeSelectionBetween(view, changed.resolve(0))).toBeNull();
});

it('recognizes complete root content blocks in either direction without absorbing a neighbor', () => {
  const { view } = fixture();
  const doc = view.state.doc;
  for (const [from, to] of [
    [1, doc.content.size],
    [doc.content.size, 1],
  ]) {
    const selection = nativeBlockSelection(doc, doc.resolve(from), doc.resolve(to));
    expect(selection).toBeInstanceOf(NodeSelection);
    expect(selection?.from).toBe(1);
    expect(selection?.to).toBe(doc.content.size);
  }
  expect(nativeBlockSelection(doc, doc.resolve(0), doc.resolve(doc.content.size))).toBeNull();
});

it('leaves composition-owned ranges with the input method', () => {
  const { dom, view, range, dispatch } = fixture();
  range.selectNode(dom.querySelector('section')!);
  Object.defineProperty(view, 'composing', { value: true });
  expect(nativeSelectionBetween(view, view.state.doc.resolve(0))).toBeNull();
  syncNativeTextSelection(view);
  expect(dispatch).not.toHaveBeenCalled();
});

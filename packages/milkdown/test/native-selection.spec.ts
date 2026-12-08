import { afterEach, expect, it, vi } from 'vite-plus/test';
import { Schema } from '@milkdown/kit/prose/model';
import { EditorState, NodeSelection, TextSelection, type Transaction } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { syncNativeTextSelection } from '../src/wysiwyg/native-selection';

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

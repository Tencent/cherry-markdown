import { Plugin, PluginKey } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet, type EditorView } from '@milkdown/kit/prose/view';
import type { Node } from '@milkdown/kit/prose/model';
import { widget, type ReviewMarks } from '../decorations';

function channel(transient: boolean) {
  const key = new PluginKey<DecorationSet>();
  const plugin = new Plugin<DecorationSet>({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, value) {
        const next = tr.getMeta(key);
        if (next) return next;
        if (transient && (tr.docChanged || tr.selectionSet)) return DecorationSet.empty;
        return value.map(tr.mapping, tr.doc);
      },
    },
    props: { decorations: (state) => key.getState(state) },
  });
  function set(view: EditorView, items: Decoration[]) {
    if (view.isDestroyed) return;
    const { doc, tr } = view.state;
    view.dispatch(tr.setMeta(key, DecorationSet.create(doc, items)).setMeta('addToHistory', false));
  }
  return { plugin, set };
}
export const insertion = channel(true);
export function markInsertion(view: EditorView, visible: boolean) {
  insertion.set(
    view,
    visible ? [Decoration.widget(view.state.selection.to, () => widget('', 'ai-insertion'), { side: 1 })] : [],
  );
}
export const ghost = channel(true);
export const review = channel(false);
export function suggest(view: EditorView, head: number, text: string) {
  ghost.set(view, [Decoration.widget(head, () => widget(text, 'ai-ghost'), { side: 1 })]);
  return () => ghost.set(view, []);
}

interface Token {
  type: string;
  value?: string;
  children?: Token[];
  position?: { start: { offset?: number }; end: { offset?: number } };
}
interface Parser {
  parse(markdown: string): Token;
}

// Match only visible Markdown tokens. Link destinations and other syntax can
// repeat the next text run, and are not positions in the ProseMirror document.
export function positions(doc: Node, markdown: string, parser: Parser) {
  const offsets: number[] = [];
  let visible = '';
  function visit(node: Token) {
    if (node.children) {
      node.children.forEach(visit);
      return;
    }
    if (!node.value || !['text', 'inlineCode', 'code', 'html'].includes(node.type)) return;
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    const raw = markdown.slice(start, end);
    let index = Math.max(0, raw.indexOf(node.value));
    // Both editors count UTF-16 units, including surrogate pairs.
    for (const unit of node.value.split('')) {
      const match = raw.indexOf(unit, index);
      if (match !== -1) index = match;
      offsets.push(start + Math.min(index, end - start));
      index += 1;
    }
    visible += node.value;
  }
  visit(parser.parse(markdown));
  let cursor = 0;
  const runs: { start: number; end: number; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (!node.text) return;
    const start = visible.indexOf(node.text, cursor);
    if (start < 0) return;
    cursor = start + node.text.length;
    let first = start;
    for (let i = start + 1; i <= cursor; i++) {
      if (i === cursor || offsets[i] !== offsets[i - 1] + 1) {
        runs.push({ start: offsets[first], end: offsets[i - 1] + 1, pos: pos + first - start });
        first = i;
      }
    }
  });
  return (offset: number, end = false) => {
    let lo = 0;
    let hi = runs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (runs[mid].end < offset || (!end && runs[mid].end === offset)) lo = mid + 1;
      else hi = mid;
    }
    const run = runs[lo];
    const prev = runs[lo - 1];
    if (run && offset >= run.start) return run.pos + offset - run.start;
    if (prev && (end || !run)) return prev.pos + prev.end - prev.start;
    return run?.pos ?? Math.min(1, doc.content.size);
  };
}
export function decorate(view: EditorView, parser: Parser, marks?: ReviewMarks) {
  if (!marks) return review.set(view, []);
  const { markdown } = marks;
  const locate = positions(view.state.doc, markdown, parser);
  // An insertion before a line break belongs to the preceding text, even when
  // closing Markdown delimiters separate it from the last visible character.
  function reviewAnchor(offset: number) {
    const atLineEnd = markdown[offset] === '\n' && offset > 0 && markdown[offset - 1] !== '\n';
    return locate(offset, atLineEnd);
  }
  const items: Decoration[] = [];
  for (const item of marks.items) {
    const from = item.from === item.to ? reviewAnchor(item.from) : locate(item.from);
    const to = locate(item.to, true);
    if (item.text === undefined && to > from) {
      items.push(Decoration.inline(from, to, { class: item.className, 'data-review-index': String(item.index) }));
    } else if (item.className !== 'review-hidden') {
      const text = item.text ?? markdown.slice(item.from, item.to);
      items.push(Decoration.widget(from, () => widget(text, item.className, item.index), { side: 1 }));
    }
  }
  review.set(view, items);
  if (marks.reveal !== undefined) {
    const { node } = view.domAtPos(reviewAnchor(marks.reveal));
    (node instanceof Element ? node : node.parentElement)?.scrollIntoView({ block: 'nearest' });
  }
}

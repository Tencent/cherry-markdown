import { StateEffect, StateField, type Range } from '@codemirror/state';
import { EditorView, Decoration, WidgetType, type DecorationSet } from '@codemirror/view';
import { widget, type ReviewMarks } from '../decorations';

class Suggestion extends WidgetType {
  constructor(
    readonly text: string,
    readonly className: string,
    readonly index?: number,
  ) {
    super();
  }
  eq(other: Suggestion) {
    return this.index === other.index && this.text === other.text && this.className === other.className;
  }
  toDOM() {
    return widget(this.text, this.className, this.index);
  }
}

function channel(transient: boolean) {
  const set = StateEffect.define<DecorationSet>();
  const field = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(value, tr) {
      for (const effect of tr.effects) if (effect.is(set)) return effect.value;
      if (transient && (tr.docChanged || tr.selection)) return Decoration.none;
      return value.map(tr.changes);
    },
    provide: (f) => EditorView.decorations.from(f),
  });
  return (view: EditorView, ranges: Range<Decoration>[], reveal?: number) => {
    if (!view.dom.isConnected) return;
    const effects: StateEffect<unknown>[] = [];
    if (!view.state.field(field, false)) {
      if (!ranges.length) return;
      effects.push(StateEffect.appendConfig.of(field));
    }
    effects.push(set.of(Decoration.set(ranges, true)));
    if (reveal !== undefined) effects.push(EditorView.scrollIntoView(reveal, { y: 'center' }));
    view.dispatch({ effects });
  };
}
const insertion = channel(true);
export function markInsertion(view: EditorView, visible: boolean) {
  insertion(
    view,
    visible
      ? [Decoration.widget({ widget: new Suggestion('', 'ai-insertion'), side: 1 }).range(view.state.selection.main.to)]
      : [],
  );
}
const ghost = channel(true);
const review = channel(false);
export function suggest(view: EditorView, head: number, text: string) {
  ghost(view, [Decoration.widget({ widget: new Suggestion(text, 'ai-ghost'), side: 1 }).range(head)]);
  return () => ghost(view, []);
}

export function decorate(view: EditorView, marks?: ReviewMarks) {
  if (!marks) return review(view, []);
  const doc = view.state.doc.toString();
  if (doc !== marks.markdown.replace(/\r\n?/g, '\n')) return;
  const cr: number[] = [];
  for (const match of marks.markdown.matchAll(/\r\n/g)) cr.push(match.index);
  const position = (offset: number) => {
    let lo = 0;
    let hi = cr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cr[mid] < offset) lo = mid + 1;
      else hi = mid;
    }
    return offset - lo;
  };
  const ranges: Range<Decoration>[] = [];
  for (const item of marks.items) {
    const from = position(item.from);
    const to = position(item.to);
    if (item.text !== undefined)
      ranges.push(
        Decoration.widget({ widget: new Suggestion(item.text, item.className, item.index), side: 1 }).range(from),
      );
    else if (to > from)
      ranges.push(
        Decoration.mark({ class: item.className, attributes: { 'data-review-index': String(item.index) } }).range(
          from,
          to,
        ),
      );
  }
  review(view, ranges, marks.reveal === undefined ? undefined : position(marks.reveal));
}

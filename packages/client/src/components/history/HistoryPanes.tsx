import { computed, defineComponent, ref, watch, watchPostEffect, type PropType } from 'vue';
import { FileIcon, HistoryIcon } from 'tdesign-icons-vue-next';
import { currentTheme } from '@/services/theme';
import { codeAppearance } from '@/adapters/cherry/renderOptions';
import { t } from '@/i18n';
import type { Part } from '@/services/review';
import { historyRows, type Cell, type Side } from './historyRows';

function sourceLine(cell: Cell, side: Side) {
  const line = cell.lines[0];
  if (!line) return null;
  const { part, number, text } = line;
  const inline = part.index >= 0 && part.before.length === 1 && part.after.length === 1;
  return (
    <div class="vh-line">
      <span>{number}</span>
      <code>
        {inline
          ? part.spans.map((span) => {
              if (span.type === 'equal') return span.text;
              if (span.type === (side === 'before' ? 'delete' : 'insert'))
                return <mark class="vh-mark">{span.text}</mark>;
              return null;
            })
          : text}
      </code>
    </div>
  );
}
export default defineComponent({
  props: {
    parts: { type: Array as PropType<Part[]>, required: true },
    source: Boolean,
    sync: Boolean,
    current: { type: Number, required: true },
    stamp: String,
    previous: Boolean,
    previousStamp: String,
    dual: Boolean,
  },
  emits: ['jump'],
  setup(props, { emit }) {
    const rows = computed(() => historyRows(props.parts, props.source));
    const root = ref<HTMLElement>();
    const panes = () => Array.from(root.value?.querySelectorAll<HTMLElement>('.vh-paper') ?? []);
    const expected = new WeakMap<HTMLElement, number>();
    function scroll(event: Event) {
      const pane = event.currentTarget as HTMLElement;
      if (!props.sync || expected.get(pane) === pane.scrollTop) return;
      expected.delete(pane);
      for (const other of panes())
        if (other !== pane) {
          other.scrollTop = pane.scrollTop;
          expected.set(other, other.scrollTop);
        }
    }
    function reveal() {
      for (const pane of panes()) {
        const active = pane.querySelector<HTMLElement>('.vh-active');
        pane.scrollTop = active ? Math.max(0, active.offsetTop - pane.clientHeight / 3) : 0;
      }
    }
    watchPostEffect((cleanup) => {
      if (!root.value || !rows.value.length) return;
      const [left, right] = panes();
      if (!left || !right) {
        left?.querySelectorAll<HTMLElement>('.vh-cell').forEach((cell) => cell.style.removeProperty('min-height'));
        reveal();
        return;
      }
      const cells = [left, right].map((p) => Array.from(p.querySelectorAll<HTMLElement>('.vh-cell')));
      const align = () => {
        const heights = cells[0].map((el, i) =>
          Math.max(
            el.firstElementChild!.getBoundingClientRect().height,
            cells[1][i].firstElementChild!.getBoundingClientRect().height,
          ),
        );
        for (const column of cells) column.forEach((el, i) => el.style.setProperty('min-height', `${heights[i]}px`));
      };
      align();
      reveal();
      let width = left.clientWidth;
      const observer = new ResizeObserver(() => {
        if (width !== left.clientWidth) {
          width = left.clientWidth;
          align();
        }
      });
      observer.observe(left);
      cleanup(() => observer.disconnect());
    });
    watch(() => props.current, reveal, { flush: 'post' });
    watch(
      () => props.sync,
      (sync) => {
        if (sync) reveal();
      },
    );
    function pane(side: Side) {
      const old = side === 'before';
      const base = props.previous ? 'history.previous' : 'review.before';
      const caption = props.previous ? props.previousStamp || t('history.blank') : t('history.editor');
      const plus = props.previous ? 'history.added' : 'history.plus';
      const theme = `theme__${currentTheme.value}`;
      return (
        <section class={['vh-pane', side]} key={side}>
          <div class="vh-caption">
            {old ? <FileIcon /> : <HistoryIcon />}
            <b>{t(old ? base : 'history.selected')}</b>
            <small>{old ? caption : props.stamp}</small>
            {props.dual && props.parts.some((p) => p.index >= 0) && <em>{t(old ? 'history.minus' : plus)}</em>}
          </div>
          <div
            class={['vh-paper', props.source ? 'vh-source' : 'cherry', theme]}
            data-code-block-theme={codeAppearance.value.theme}
            data-inline-code-theme="red"
            data-code-wrap={codeAppearance.value.wrap ? 'wrap' : 'nowrap'}
            onScroll={scroll}
          >
            {rows.value.map((row, index) => {
              const cell = row[side];
              const changed = cell.lines.some((line) => line.part.index >= 0);
              return (
                <div
                  key={index}
                  class={[
                    'vh-cell',
                    {
                      'vh-active': row.indices.includes(props.current),
                      'vh-change': changed && cell.lines.length,
                      'vh-gap': !cell.lines.length,
                    },
                  ]}
                  onClick={() => {
                    if (row.indices.length) emit('jump', row.indices[0]);
                  }}
                >
                  {props.source ? (
                    <div>{sourceLine(cell, side)}</div>
                  ) : (
                    <div class={['cherry-markdown', theme]} innerHTML={cell.html} />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      );
    }
    return () => (
      <div class="vh-panes" ref={root}>
        {pane('before')}
        {props.dual && pane('after')}
      </div>
    );
  },
});

import { computed, defineComponent, ref, watch, onMounted, onBeforeUnmount, watchPostEffect, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { Popup } from 'tdesign-vue-next/es/popup';
import {
  AiIcon,
  HistoryIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  CloseIcon,
  CheckIcon,
  DeleteIcon,
  PaletteIcon,
  ViewColumnIcon,
} from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import { preview } from '@/services/aiPreview';
import type { Part } from '@/services/review';
import { formatVersionLabel, type VersionRecord } from '@/services/localVersions';
import { buildThemeList, currentTheme } from '@/services/theme';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import type { Review } from '@/composables/useReview';
import { useComparison } from './useComparison';
import { reviewMarks } from '@/adapters/decorations';
import './review.css';

const label = (title: string) => ({ title, 'aria-label': title });
function checkpoint(item: VersionRecord) {
  if (item.checkpoint === 'ai') return t('review.beforeAi');
  if (item.checkpoint === 'history') return t('review.beforeRestore');
  return t('review.auto');
}
function richDiff(part: Part) {
  // Escape changed text before wrapping it, then sanitize the entire rendered fragment.
  const markdown = part.spans
    .map(({ type, text }) => {
      if (type === 'equal') return text;
      const tag = type === 'delete' ? 'del' : 'ins';
      const value = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<${tag}>${value || '↵'}</${tag}>`;
    })
    .join('');
  return preview(markdown);
}

export default defineComponent({
  props: {
    editor: { type: Object as PropType<ClientEditor>, required: true },
    review: { type: Object as PropType<Review>, required: true },
  },
  emits: ['ai'],
  setup(props, { emit }) {
    const { review, editor } = props;
    const {
      history,
      proposal,
      filePath,
      parts,
      failed,
      pending,
      changes,
      current,
      decisions,
      result,
      kept,
      count,
      waiting,
      before,
      target,
      display,
      confirming,
      jump,
      decide,
      reset,
    } = useComparison(review);
    const rail = ref(true);
    const root = ref<HTMLElement>();
    const dual = computed(() => editor.activeViewMode.value === 'edit&preview');
    const read = computed(() => editor.activeViewMode.value === 'previewOnly');
    const html = computed(() => preview(result.value));
    const currentHtml = computed(() => preview(before.value));
    const rendered = computed(() => parts.value.map((p) => (p.index < 0 ? preview(p.before.join('\n')) : richDiff(p))));
    const previewBox = ref<{ width: string; height: string }>();
    watchPostEffect((cleanup) => {
      if (!dual.value || editor.switching.value) return;
      const pane = editor.scrollArea('previewOnly');
      if (!pane) return;
      const observer = new ResizeObserver(() => {
        previewBox.value = { width: `${pane.offsetWidth}px`, height: `${pane.offsetHeight}px` };
      });
      observer.observe(pane);
      cleanup(() => observer.disconnect());
    });
    function selectMark(event: MouseEvent) {
      if (!(event.target instanceof Element) || display.value !== 'diff') return;
      const mark = event.target.closest<HTMLElement>('[data-review-index]');
      if (!mark?.closest('.cm-content,.ProseMirror')) return;
      jump(Number(mark.dataset.reviewIndex));
    }
    onMounted(() => document.addEventListener('click', selectMark, true));
    onBeforeUnmount(() => document.removeEventListener('click', selectMark, true));
    let previous = '';
    watchPostEffect(() => {
      const mode = editor.activeViewMode.value;
      if (editor.switching.value) return;
      const key = [mode, current.value, review.history.value, history.activeId.value, display.value].join('/');
      if (read.value || !parts.value.length || display.value === 'before') {
        editor.decorate();
        previous = '';
        return;
      }
      editor.decorate(reviewMarks(parts.value, decisions.value, current.value, display.value, key !== previous));
      previous = key;
    });
    onBeforeUnmount(() => {
      if (!editor.switching.value) editor.decorate();
    });
    const reveal = () => {
      if (dual.value) {
        const pane = root.value?.querySelector<HTMLElement>('.review-result');
        const line = changes.value[current.value]?.line;
        if (pane && line)
          pane.scrollTop = ((line - 1) / before.value.split('\n').length) * pane.scrollHeight - pane.clientHeight / 3;
        return;
      }
      const active = root.value?.querySelector<HTMLElement>('.review-block.is-current');
      if (!active) return;
      active.scrollIntoView({ block: 'nearest' });
    };
    onMounted(reveal);
    watch([current, previewBox, editor.activeViewMode, display, rail], reveal, { flush: 'post' });
    watch(editor.activeViewMode, () => {
      display.value = 'diff';
      confirming.value = false;
    });
    function source(isHistory: boolean) {
      if (!isHistory && !proposal) {
        emit('ai');
        return;
      }
      review.history.value = isHistory;
      rail.value = true;
    }
    function actions() {
      if (decisions.value[current.value])
        return (
          <Button variant="outline" size="small" onClick={() => decide()}>
            {t('review.again')}
          </Button>
        );
      return (
        <>
          <Button variant="outline" theme="success" size="small" onClick={() => decide('accept')}>
            <CheckIcon />
            {t(review.history.value ? 'review.restore' : 'review.accept')}
          </Button>
          <Button variant="outline" size="small" onClick={() => decide('keep')}>
            {t('review.keep')}
          </Button>
        </>
      );
    }
    function diff() {
      return parts.value.map((p, i) => {
        const choice = decisions.value[p.index];
        const isCurrent = p.index === current.value;
        const text = (choice === 'accept' ? p.after : p.before).join('\n');
        const unchanged = p.index < 0 || !!choice;
        function content() {
          const rich = choice ? preview(text) : rendered.value[i];
          if (unchanged || rich.includes('<del>') || rich.includes('<ins>'))
            return <div class="review-rich" innerHTML={rich} />;
          return p.spans.map((span) => {
            if (span.type === 'delete') return <del>{span.text || '↵'}</del>;
            if (span.type === 'insert') return <ins>{span.text || '↵'}</ins>;
            return span.text;
          });
        }
        return (
          <div
            class={['review-block', { 'is-change': p.index >= 0, 'is-current': isCurrent }]}
            key={i}
            onClick={(e: MouseEvent) => {
              if (p.index >= 0 && !(e.target as Element).closest('button')) jump(p.index);
            }}
          >
            {content()}
          </div>
        );
      });
    }
    function single() {
      if (display.value === 'diff') return diff();
      return <div class="review-rich" innerHTML={display.value === 'before' ? currentHtml.value : html.value} />;
    }
    function article() {
      const status = () => {
        if (failed.value) return t('review.failure');
        if (pending.value || (history.loading.value && review.history.value)) return t('history.loading');
        if (target.value === undefined) return t('history.empty');
        return '';
      };
      const message = status();
      if (message) return <div class="review-empty">{message}</div>;
      if (!read.value) {
        return dual.value && previewBox.value ? (
          <article class="review-paper review-rich review-result" style={previewBox.value} innerHTML={html.value} />
        ) : null;
      }
      return (
        <div class="review-panes">
          <section>
            <div class="review-caption review-row">
              <span>{t('review.readonly')}</span>
              {tabs()}
            </div>
            <article class="review-paper">{single()}</article>
          </section>
        </div>
      );
    }
    function tabs() {
      return (
        <RadioGroup
          theme="button"
          variant="default-filled"
          size="small"
          value={display.value}
          options={(['before', 'diff', 'after'] as const).map((value) => ({ value, label: t(`review.${value}`) }))}
          onChange={(v) => (display.value = String(v))}
        />
      );
    }
    function dock() {
      if (!changes.value.length) return parts.value.length ? <div class="review-empty">{t('review.same')}</div> : null;
      if (confirming.value)
        return (
          <div class="review-confirm">
            <div>{t('review.confirm', { count: count.value, kept: kept.value })}</div>
            <div class="review-row">
              <Button disabled={review.saving.value} variant="outline" onClick={() => (confirming.value = false)}>
                {t('common.cancel')}
              </Button>
              <Button theme="primary" loading={review.saving.value} onClick={() => void review.commit(result.value)}>
                {t(read.value ? 'review.exitPreview' : 'review.confirmButton')}
              </Button>
            </div>
          </div>
        );
      return (
        <div class="review-dock review-row">
          <Button variant="text" shape="square" {...label(t('review.prev'))} onClick={() => jump(current.value - 1)}>
            <ChevronUpIcon />
          </Button>
          <span>
            {current.value + 1} / {changes.value.length}
          </span>
          <Button variant="text" shape="square" {...label(t('review.next'))} onClick={() => jump(current.value + 1)}>
            <ChevronDownIcon />
          </Button>
          {display.value === 'diff' && actions()}
          {display.value !== 'diff' && (
            <Button size="small" variant="outline" onClick={() => (display.value = 'diff')}>
              {t('review.diff')}
            </Button>
          )}
          <Button variant="text" size="small" disabled={waiting.value === changes.value.length} onClick={reset}>
            {t('review.reset')}
          </Button>
          <Button
            theme="primary"
            disabled={!count.value || result.value === before.value}
            onClick={() => (confirming.value = true)}
          >
            {t(review.history.value ? 'review.recover' : 'review.apply', { count: count.value })}
          </Button>
        </div>
      );
    }
    function timeline() {
      return (
        <>
          <strong>{t('review.history')}</strong>
          <div class="review-list">
            {history.versions.value.map((item) => (
              <div class="review-row" key={item.id}>
                <Button
                  class="review-option"
                  variant="text"
                  aria-pressed={history.activeId.value === item.id}
                  onClick={() => (history.activeId.value = item.id)}
                >
                  <b>{formatVersionLabel(item)}</b>
                  <small>
                    {checkpoint(item)} · {t('status.chars', { count: item.size })}
                  </small>
                </Button>
                <Button
                  shape="square"
                  size="small"
                  variant="text"
                  theme="danger"
                  {...label(t('history.delete'))}
                  onClick={() => void history.deleteVersion(item)}
                >
                  <DeleteIcon />
                </Button>
              </div>
            ))}
          </div>
          {filePath && history.versions.value.length > 0 && (
            <Button variant="text" size="small" theme="danger" onClick={() => void history.clearAll()}>
              {t('history.clearAll')}
            </Button>
          )}
        </>
      );
    }
    function panel() {
      return (
        <aside class="review-rail">
          {review.history.value ? (
            timeline()
          ) : (
            <>
              <strong>{t(proposal?.selection ? 'review.selection' : 'review.all')}</strong>
              <small>{proposal?.instruction}</small>
            </>
          )}
          <strong>
            {t('review.position')} · {changes.value.length}
          </strong>
          <div class="review-list">
            {changes.value.map((p) => {
              const status = decisions.value[p.index];
              let description = t('review.pending');
              if (status) description = t(status === 'accept' ? 'review.accepted' : 'review.keep');
              return (
                <Button
                  class="review-option"
                  variant="text"
                  key={p.index}
                  aria-pressed={p.index === current.value}
                  onClick={() => jump(p.index)}
                >
                  <b>
                    {p.index + 1}. {(p.before.join('') || p.after.join('') || t('review.empty')).slice(0, 36)}
                  </b>
                  <small>
                    {t('review.line', { line: p.line })} · {description}
                  </small>
                </Button>
              );
            })}
          </div>
          <small aria-live="polite">{t('review.count', { pending: waiting.value, kept: kept.value })}</small>
          <small>{t('review.hint')}</small>
        </aside>
      );
    }
    return () => (
      <div ref={root} class="review-workspace" inert={review.saving.value || editor.switching.value}>
        <div class="review-row review-top">
          <Button variant="text" aria-pressed={!review.history.value} onClick={() => source(false)}>
            <AiIcon />
            {t('review.ai')}
          </Button>
          <Button variant="text" aria-pressed={review.history.value} onClick={() => source(true)}>
            <HistoryIcon />
            {t('review.history')}
          </Button>
          <span class="review-origin">
            {t('review.before')} →{' '}
            {review.history.value && history.activeVersion.value
              ? formatVersionLabel(history.activeVersion.value)
              : t(review.history.value ? 'review.history' : 'review.ai')}
          </span>
          {!read.value && !dual.value && tabs()}
          <Popup
            trigger="click"
            placement="bottom-right"
            content={() => (
              <div class="editor-menu">
                {buildThemeList().map((item) => (
                  <Button
                    key={item.className}
                    variant="text"
                    aria-pressed={item.className === currentTheme.value}
                    onClick={() => editor.setTheme(item.className)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            )}
          >
            <Button shape="square" variant="text" {...label(t('tools.theme'))}>
              <PaletteIcon />
            </Button>
          </Popup>
          <Button
            shape="square"
            variant="text"
            {...label(t(rail.value ? 'review.hide' : 'review.show'))}
            onClick={() => (rail.value = !rail.value)}
          >
            <ViewColumnIcon />
          </Button>
          <Button shape="square" variant="text" {...label(t('review.close'))} onClick={review.close}>
            <CloseIcon />
          </Button>
        </div>
        <div class="review-body">
          <div class="review-main">
            <div class="review-pages" inert={confirming.value}>
              {article()}
            </div>
            {dock()}
          </div>
          {rail.value && panel()}
        </div>
      </div>
    );
  },
});

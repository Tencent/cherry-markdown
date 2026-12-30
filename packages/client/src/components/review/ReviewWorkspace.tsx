import { computed, defineComponent, ref, watch, onMounted, onBeforeUnmount, watchPostEffect, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { Popup } from 'tdesign-vue-next/es/popup';
import {
  AiEdit1Icon,
  HistoryIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  CloseIcon,
  CheckIcon,
  PaletteIcon,
  ViewColumnIcon,
} from 'tdesign-icons-vue-next';
import { AssistantTabs, ModelShortcut } from '../ai/AssistantControls';
import { useAi } from '@/composables/useAi';
import { t } from '@/i18n';
import { preview } from '@/services/aiPreview';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Progress } from 'tdesign-vue-next/es/progress';
import { project, type Part } from '@/services/review';
import { buildThemeList, currentTheme } from '@/services/theme';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import type { Review } from '@/composables/useReview';
import { useComparison } from './useComparison';
import { reviewMarks } from '@/adapters/decorations';
import HistoryWorkspace from '../history/HistoryWorkspace';
import './review.css';

const label = (title: string) => ({ title, 'aria-label': title });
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
    const ai = useAi();
    const comparison = useComparison(review);
    const {
      history,
      proposal,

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
      selectAll,
      reset,
    } = comparison;
    const rail = ref(true);
    const themeOpen = ref(false);
    const root = ref<HTMLElement>();
    const dual = computed(() => editor.activeViewMode.value === 'edit&preview');
    const read = computed(() => editor.activeViewMode.value === 'previewOnly');
    const html = computed(() => preview(result.value));
    const suggested = computed(() => preview(project(parts.value, decisions.value, true)));
    const currentHtml = computed(() => preview(before.value));
    const rendered = computed(() => parts.value.map((p) => (p.index < 0 ? preview(p.before.join('\n')) : richDiff(p))));
    const previewBox = ref<{ width: string; height: string }>();
    watchPostEffect((cleanup) => {
      if (review.history.value || !dual.value || editor.switching.value) return;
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
      if (review.history.value || read.value || !parts.value.length || display.value === 'before') {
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
    watch([current, parts, previewBox, editor.activeViewMode, display, rail], reveal, { flush: 'post' });
    watch(editor.activeViewMode, () => {
      display.value = 'diff';
      confirming.value = false;
    });
    function source(isHistory: boolean) {
      if (!isHistory && !proposal) {
        emit('ai');
        return;
      }
      if (isHistory) history.activeId.value = null;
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
          <Button theme="primary" size="small" onClick={() => decide('accept')}>
            <CheckIcon />
            {t('review.accept')}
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
        if (pending.value) return t('history.loading');
        if (target.value === undefined) return t('history.empty');
        return '';
      };
      const message = status();
      if (message) return <div class="review-empty">{message}</div>;
      if (!read.value) {
        const page = display.value === 'before' ? currentHtml : html;
        const suggestion = 'review.suggested';
        const caption = display.value === 'before' ? 'review.before' : 'review.after';
        return dual.value && previewBox.value ? (
          <article class="review-paper review-rich review-result" style={previewBox.value}>
            <small>{t(display.value === 'diff' ? suggestion : caption)}</small>
            <div innerHTML={display.value === 'diff' ? suggested.value : page.value} />
          </article>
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
    const dockEl = ref<HTMLElement>();
    let frame = 0;
    function position() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const bar = dockEl.value;
        const parent = bar?.offsetParent;
        if (!bar || !parent) return;
        const mark = parent.querySelector('[data-review-index].is-current,.review-block.is-current');
        const line = mark?.closest('.cm-line,.ProseMirror p,.ProseMirror h1,.ProseMirror h2,.review-block');
        const rect = line?.getBoundingClientRect();
        const box = parent.getBoundingClientRect();
        const top = rect ? rect.bottom - box.top - 43 : 0;
        const end =
          (root.value?.querySelector('.review-result,.review-rail')?.getBoundingClientRect().left ?? box.right) -
          box.left;
        if (
          !rect ||
          top < 64 ||
          top + bar.offsetHeight > box.height - 36 ||
          bar.offsetWidth > end ||
          display.value !== 'diff'
        ) {
          bar.classList.remove('floating');
          return;
        }
        bar.style.left = `${Math.max(4, Math.min(end - bar.offsetWidth - 4, rect.left - box.left))}px`;
        bar.style.top = `${top}px`;
        bar.classList.add('floating');
      });
    }
    function navigate(e: KeyboardEvent) {
      if (
        review.history.value ||
        !e.altKey ||
        e.isComposing ||
        confirming.value ||
        document.querySelector('.t-dialog__ctx:not([style*="display: none"]) .t-dialog:focus-within')
      )
        return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      jump(current.value + (e.key === 'ArrowUp' ? -1 : 1));
    }
    onMounted(() => {
      document.addEventListener('scroll', position, true);
      window.addEventListener('resize', position);
      document.addEventListener('keydown', navigate, true);
    });
    onBeforeUnmount(() => {
      document.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      document.removeEventListener('keydown', navigate, true);
      cancelAnimationFrame(frame);
    });
    watch(
      [current, parts, rail, display, previewBox, editor.activeViewMode, () => decisions.value[current.value]],
      () => {
        root.value?.querySelector('.review-entry.active')?.scrollIntoView({ block: 'nearest' });
        position();
      },
      { flush: 'post', immediate: true },
    );
    function applyButton() {
      return (
        <Button
          theme="primary"
          block={rail.value}
          disabled={!count.value || result.value === before.value}
          onClick={() => (confirming.value = true)}
        >
          {t('review.apply', { count: count.value })}
        </Button>
      );
    }
    function dock() {
      if (!changes.value.length) return parts.value.length ? <div class="review-empty">{t('review.same')}</div> : null;
      return (
        <>
          <div ref={dockEl} class="review-dock review-row">
            {display.value === 'diff' ? (
              actions()
            ) : (
              <Button variant="outline" size="small" onClick={() => (display.value = 'diff')}>
                {t('review.diff')}
              </Button>
            )}
            <small>
              {current.value + 1} / {changes.value.length}
            </small>
            <Button
              variant="text"
              shape="square"
              size="small"
              {...label(t('review.prev'))}
              onClick={() => jump(current.value - 1)}
            >
              <ChevronUpIcon />
            </Button>
            <Button
              variant="text"
              shape="square"
              size="small"
              {...label(t('review.next'))}
              onClick={() => jump(current.value + 1)}
            >
              <ChevronDownIcon />
            </Button>
            {!rail.value && applyButton()}
          </div>
          <Dialog
            placement="center"
            width="min(430px,94vw)"
            visible={confirming.value}
            header={t('review.apply', { count: count.value })}
            confirmBtn={{
              content: t(read.value ? 'review.exitPreview' : 'review.confirmButton'),
              loading: review.saving.value,
            }}
            cancelBtn={t('common.cancel')}
            onClose={() => {
              if (!review.saving.value) confirming.value = false;
            }}
            onConfirm={() => {
              if (!confirming.value) return;
              if (count.value) void review.commit(result.value);
            }}
          >
            {t('review.confirm', { count: count.value, kept: kept.value + waiting.value })}
          </Dialog>
        </>
      );
    }
    function panel() {
      const total = changes.value.length;
      return (
        <aside class="review-rail">
          <>
            <div class="review-row">
              <AiEdit1Icon />
              <strong>{t('ai.title')}</strong>
              <Button size="small" variant="outline" onClick={() => ai.open('skills')}>
                {t('settings.skills')}
              </Button>
            </div>
            <AssistantTabs
              mode="polish"
              onChoose={(id) => {
                ai.requestedMode.value = id;
                emit('ai');
              }}
            />
            <div class="review-row">
              <small>{t('review.complete')}</small>
              <Button variant="outline" size="small" onClick={() => emit('ai')}>
                {t('review.adjust')}
              </Button>
            </div>
            <small>
              {t(proposal?.selection ? 'review.selection' : 'review.all')} · {proposal?.instruction}
            </small>
          </>
          {!!total && (
            <>
              <div class="review-progress" aria-live="polite">
                <div class="review-row">
                  <b>{waiting.value}</b>
                  {t('review.pending')}
                  <small>{t('review.progress', { count: count.value, kept: kept.value })}</small>
                </div>
                <Progress
                  percentage={Math.round((100 * (total - waiting.value)) / total)}
                  label={false}
                  strokeWidth={4}
                />
              </div>
              <div class="review-row">
                <strong>{t('review.position')}</strong>
                {waiting.value < total && (
                  <Button size="small" variant="outline" onClick={reset}>
                    {t('review.reset')}
                  </Button>
                )}
                <Button
                  size="small"
                  theme="primary"
                  variant="text"
                  disabled={count.value === total}
                  onClick={selectAll}
                >
                  {t('review.selectAll')}
                </Button>
              </div>
              <div class="review-list">
                {changes.value.map((p) => {
                  const state = decisions.value[p.index];
                  const active = current.value === p.index;
                  return (
                    <div key={p.index} class={['review-entry', { active }]}>
                      <Button class="review-option" variant="text" aria-pressed={active} onClick={() => jump(p.index)}>
                        <b>
                          <i>{p.index + 1}</i>
                          {t(
                            state
                              ? ({ accept: 'review.accepted', keep: 'review.keep' } as const)[state]
                              : 'review.pending',
                          )}
                          <small>{t('review.line', { line: p.line })}</small>
                        </b>
                        <small>{(p.after.join(' ') || p.before.join(' ') || t('review.empty')).slice(0, 100)}</small>
                      </Button>
                      {active && display.value === 'diff' && <div class="review-row">{actions()}</div>}
                    </div>
                  );
                })}
              </div>
              <div class="review-footer">
                <div class="review-row">
                  <small>{t('review.hint')}</small>
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => (display.value = display.value === 'after' ? 'diff' : 'after')}
                  >
                    {t(display.value === 'after' ? 'review.diff' : 'review.after')}
                  </Button>
                </div>
                {applyButton()}
                <ModelShortcut />
              </div>
            </>
          )}
        </aside>
      );
    }
    return () =>
      review.history.value ? (
        <HistoryWorkspace review={review} comparison={comparison} />
      ) : (
        <div ref={root} class="review-workspace" inert={review.saving.value || editor.switching.value}>
          <div class="review-row review-top">
            <Button variant="text" aria-pressed={!review.history.value} onClick={() => source(false)}>
              <AiEdit1Icon />
              {t('review.ai')}
            </Button>
            <Button variant="text" aria-pressed={review.history.value} onClick={() => source(true)}>
              <HistoryIcon />
              {t('review.history')}
            </Button>
            <span class="review-origin">
              {t('review.before')} → {t('review.ai')}
            </span>
            {!read.value && tabs()}
            <Popup
              visible={themeOpen.value}
              onVisibleChange={(value) => (themeOpen.value = value)}
              trigger="click"
              placement="bottom-right"
              content={() => (
                <div class="editor-menu">
                  {buildThemeList().map((item) => (
                    <Button
                      key={item.className}
                      variant="text"
                      aria-pressed={item.className === currentTheme.value}
                      onClick={() => {
                        themeOpen.value = false;
                        editor.setTheme(item.className);
                      }}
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

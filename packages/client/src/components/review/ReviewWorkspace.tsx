import { computed, defineComponent, ref, type PropType } from 'vue';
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
import { preview } from '@/services/reviewPreview';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Progress } from 'tdesign-vue-next/es/progress';
import { project, type Part } from '@/services/review';
import { buildThemeList, currentTheme } from '@/services/theme';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import type { Review } from '@/composables/useReview';
import { useComparison } from './useComparison';
import { useReviewViewport } from './useReviewViewport';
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
    const panelVisible = ref(true);
    const themeOpen = ref(false);
    const { root, actionBar, isSplitView, isPreviewOnly, previewSize } = useReviewViewport(
      editor,
      review,
      comparison,
      panelVisible,
    );
    const html = computed(() => preview(result.value));
    const suggested = computed(() => preview(project(parts.value, decisions.value, true)));
    const currentHtml = computed(() => preview(before.value));
    const rendered = computed(() => parts.value.map((p) => (p.index < 0 ? preview(p.before.join('\n')) : richDiff(p))));

    function switchSource(isHistory: boolean) {
      if (!isHistory && !proposal) {
        emit('ai');
        return;
      }
      if (isHistory) history.activeId.value = null;
      review.history.value = isHistory;
      panelVisible.value = true;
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
      if (!isPreviewOnly.value) {
        const page = display.value === 'before' ? currentHtml : html;
        const suggestion = 'review.suggested';
        const caption = display.value === 'before' ? 'review.before' : 'review.after';
        return isSplitView.value && previewSize.value ? (
          <article class="review-paper review-rich review-result" style={previewSize.value}>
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
    function applyButton() {
      return (
        <Button
          theme="primary"
          block={panelVisible.value}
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
          <div ref={actionBar} class="review-dock review-row">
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
            {!panelVisible.value && applyButton()}
          </div>
          <Dialog
            placement="center"
            width="min(430px,94vw)"
            visible={confirming.value}
            header={t('review.apply', { count: count.value })}
            confirmBtn={{
              content: t(isPreviewOnly.value ? 'review.exitPreview' : 'review.confirmButton'),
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
            <Button variant="text" aria-pressed={!review.history.value} onClick={() => switchSource(false)}>
              <AiEdit1Icon />
              {t('review.ai')}
            </Button>
            <Button variant="text" aria-pressed={review.history.value} onClick={() => switchSource(true)}>
              <HistoryIcon />
              {t('review.history')}
            </Button>
            <span class="review-origin">
              {t('review.before')} → {t('review.ai')}
            </span>
            {!isPreviewOnly.value && tabs()}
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
              {...label(t(panelVisible.value ? 'review.hide' : 'review.show'))}
              onClick={() => (panelVisible.value = !panelVisible.value)}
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
            {panelVisible.value && panel()}
          </div>
        </div>
      );
  },
});

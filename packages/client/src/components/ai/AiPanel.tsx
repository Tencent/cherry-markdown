import type { Mode } from '@/services/ai/skills';
import { computed, defineComponent, ref, watch, type PropType } from 'vue';
import {
  AiIcon,
  AiEdit1Icon,
  AppIcon,
  HistoryIcon,
  ChevronRightIcon,
  ChevronLeftIcon,
  CloseIcon,
} from 'tdesign-icons-vue-next';
import { Button } from 'tdesign-vue-next/es/button';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { Textarea } from 'tdesign-vue-next/es/textarea';
import { Select } from 'tdesign-vue-next/es/select';
import { t } from '@/i18n';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import type { Proposal } from '@/composables/useReview';
import { AssistantTabs, ModelShortcut } from './AssistantControls';
import { useGenerationSession } from './useGenerationSession';
import GenerationHistory from './GenerationHistory';
import InsertActions from './InsertActions';
import GenerationResult from './GenerationResult';
import './ai.css';

export default defineComponent({
  props: { active: Boolean, editor: { type: Object as PropType<ClientEditor>, required: true } },
  emits: { inserted: (_before: string, _model: string) => true, review: (_proposal: Proposal) => true },
  setup(props, { emit }) {
    const { editor } = props;

    const { ai, history, library, mode, skills, host, selection, whole, polish, choose, open, panes, running } =
      useGenerationSession(
        editor,
        computed(() => props.active),
        (p) => emit('review', p),
      );
    function renderPane(key: Mode) {
      const {
        current,
        versions,
        visible,
        busy,
        skill,
        available,
        instruction,
        original,
        stale,
        error,
        elapsed,
        partial,
        stop,
        follow,
        run,
      } = panes[key];
      const scroll = ref<HTMLElement>();
      let followEnd = true;
      watch(busy, () => (followEnd = true));
      watch(
        [partial, visible],
        () => {
          if (visible.value && followEnd && scroll.value) scroll.value.scrollTop = scroll.value.scrollHeight;
        },
        { flush: 'post' },
      );
      const labels = { write: 'ai.generate', summary: 'ai.summarize', polish: 'ai.suggest' } as const;
      function form() {
        const writing = key === 'write';
        const scope = t(key === 'summary' || whole.value ? 'ai.document' : 'ai.selection');
        const notice = writing ? t('ai.only', { host: host.value }) : t('ai.send', { host: host.value, scope });
        if (!skill.value)
          return (
            <div class="ai-row">
              <small>{t('ai.noSkill')}</small>
              <Button variant="outline" theme="primary" onClick={() => ai.open('skills')}>
                {t('ai.enableSkill')}
              </Button>
            </div>
          );
        return (
          <section class="ai-compose">
            <div class="ai-field">
              <strong>{t('ai.use')}</strong>
              <Select
                aria-label={t('ai.use')}
                disabled={busy.value}
                value={skill.value.name}
                options={available.value.map(({ name }) => ({ label: name, value: name }))}
                onChange={(v) => (skills[key] = String(v))}
              />
            </div>
            {key === 'polish' && (
              <div class="ai-row">
                <strong>{t('ai.scope')}</strong>
                <RadioGroup
                  theme="button"
                  variant="default-filled"
                  size="small"
                  disabled={busy.value}
                  value={Number(whole.value)}
                  options={[
                    { label: t('ai.selection'), value: 0, disabled: !selection.value },
                    { label: t('ai.document'), value: 1 },
                  ]}
                  onChange={(v) => (whole.value = v === 1)}
                />
              </div>
            )}
            {key === 'polish' && !whole.value && (
              <small class="ai-excerpt">
                {selection.value.slice(0, 90)} · {t('status.chars', { count: selection.value.length })}
              </small>
            )}
            <strong>{t(writing ? 'ai.writeLabel' : 'ai.extra')}</strong>
            <Textarea
              autosize={{ minRows: 3, maxRows: 6 }}
              readonly={busy.value}
              value={instruction.value}
              placeholder={t(writing ? 'ai.requirements' : 'ai.extra')}
              aria-label={t(writing ? 'ai.requirements' : 'ai.extra')}
              onChange={(v) => (instruction.value = String(v))}
            />
            <div class="ai-row">
              <small title={notice}>{host.value ? notice : t('ai.configure')}</small>
              {busy.value ? (
                <Button variant="outline" theme="danger" onClick={stop}>
                  {t('ai.stop')}
                </Button>
              ) : (
                <Button
                  theme="primary"
                  icon={() => <AiIcon />}
                  disabled={editor.switching.value || (!!host.value && writing && !instruction.value.trim())}
                  onClick={() => void run()}
                >
                  {t(host.value ? labels[key] : 'ai.model')}
                </Button>
              )}
            </div>
          </section>
        );
      }
      function pager() {
        const group = versions.value;
        const index = group.findIndex((item) => item.id === current.value?.id);
        return (
          <div class="ai-pages">
            <Button
              shape="square"
              variant="text"
              size="small"
              aria-label={t('review.prev')}
              disabled={index >= group.length - 1}
              onClick={() => open(group[index + 1])}
            >
              <ChevronLeftIcon />
            </Button>
            {group.length - index} / {group.length}
            <Button
              shape="square"
              variant="text"
              size="small"
              aria-label={t('review.next')}
              disabled={index <= 0}
              onClick={() => open(group[index - 1])}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        );
      }
      function result() {
        const waiting = ai.requests.shouldStream(ai.config.value) ? 'ai.waitingText' : 'ai.waitingFull';
        if (busy.value)
          return (
            <section class="ai-sheet">
              <div class="ai-row">
                <strong role="status">{t(partial.value ? 'ai.processing' : waiting)}</strong>
                <small>
                  {t('ai.elapsed', { seconds: (elapsed.value / 1000).toFixed(1), count: partial.value.length })}
                </small>
              </div>
              <div
                class="ai-scroll ai-text ai-stream"
                ref={scroll}
                onScroll={() => {
                  const el = scroll.value;
                  if (el) followEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
                }}
              >
                {partial.value}
              </div>
            </section>
          );
        const item = current.value;
        if (!item) return null;
        const status = history.status.value[item.id];
        const proposal = original.value?.proposal;
        const target = proposal?.selection ? 'selection' : 'document';
        const fallback = item.mode === 'summary' ? 'preview' : 'insert';
        return (
          <GenerationResult
            key={item.id}
            target={proposal ? target : fallback}
            source={original.value?.source ?? ''}
            text={item.text}
            canPolish={
              !!original.value &&
              polish.value &&
              !running.has('polish') &&
              editor.activeViewMode.value !== 'previewOnly'
            }
            disabled={stale.value}
            onPolish={follow}
            canAgain={skill.value?.name === item.skill && item.instruction === instruction.value.trim()}
            onAgain={run}
          >
            {{
              versions: pager,
              status: () => (
                <div class="ai-row ai-save-status">
                  <small>
                    {item.partial && `${t('ai.partial')} · `}
                    {item.model} ·{' '}
                    {t('ai.elapsed', { seconds: (item.duration / 1000).toFixed(1), count: item.text.length })}
                  </small>
                  {status === 'failed' ? (
                    <Button size="small" theme="danger" variant="outline" onClick={() => void history.add(item)}>
                      {t('ai.notSaved')}
                    </Button>
                  ) : (
                    <small role="status">{t(status === 'saving' ? 'ai.saving' : 'ai.savedLocal')}</small>
                  )}
                </div>
              ),
            }}
          </GenerationResult>
        );
      }
      function footer() {
        const item = current.value;
        if (!item || busy.value) return null;
        if (original.value?.proposal)
          return (
            <Button
              theme="primary"
              block
              disabled={stale.value || editor.switching.value}
              onClick={() => {
                if (original.value?.proposal) emit('review', original.value.proposal);
              }}
            >
              {t('review.open')}
            </Button>
          );
        if (item.mode === 'summary') return null;
        return (
          <InsertActions
            editor={editor}
            text={item.text}
            selected={!!selection.value}
            onInserted={(before) => emit('inserted', before, item.model)}
          />
        );
      }
      return {
        footer,
        stack: () => (
          <div key={key} class="ai-stack" hidden={!visible.value}>
            {form()}
            {error.value && <div role="alert">{error.value}</div>}
            {stale.value && <small>{t('ai.stale')}</small>}
            {current.value?.mode === 'polish' && !original.value && !busy.value && <small>{t('ai.reuseOld')}</small>}
            {current.value &&
              !busy.value &&
              (current.value.instruction !== instruction.value.trim() || skill.value?.name !== current.value.skill) && (
                <small class="ai-excerpt">
                  {current.value.skill} · {current.value.instruction.slice(0, 90) || t('ai.document')}
                </small>
              )}
            {result()}
          </div>
        ),
      };
    }
    const views = { write: renderPane('write'), polish: renderPane('polish'), summary: renderPane('summary') };
    return () => (
      <aside class="ai-panel" hidden={!props.active} aria-label={t('ai.title')}>
        <div class="ai-row ai-head">
          <span class="ai-brand">
            <AiEdit1Icon />
          </span>
          <strong>{t('ai.title')}</strong>
          <Button
            size="small"
            variant="outline"
            icon={() => <HistoryIcon />}
            aria-label={t('ai.history')}

            onClick={() => (library.value = !library.value)}
          >
            {t('ai.historyShort')}
          </Button>
          <Button
            size="small"
            variant="outline"
            icon={() => <AppIcon />}
            aria-label={t('settings.skills')}
            onClick={() => ai.open('skills')}
          >
            {t('ai.skillShort')}
          </Button>
          <Button
            shape="square"
            variant="text"
            aria-label={t('common.close')}
            onClick={() => (ai.visible.value = false)}
          >
            <CloseIcon />
          </Button>
        </div>

        {library.value ? (
          <GenerationHistory running={running} onClose={() => (library.value = false)} onOpen={open} />
        ) : (
          <AssistantTabs mode={mode.value} onChoose={choose} running={running} />
        )}
        {views.write.stack()}
        {views.polish.stack()}
        {views.summary.stack()}
        {props.active && !library.value && (
          <footer class="ai-foot" key={`footer-${mode.value}`}>
            {views[mode.value].footer()}
            <ModelShortcut />
          </footer>
        )}
      </aside>
    );
  },
});

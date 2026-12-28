import { computed, defineComponent, onMounted, onUnmounted, ref, shallowRef, watch, type PropType } from 'vue';
import { AiIcon, AiEdit1Icon, Edit1Icon, FileSearchIcon, SettingIcon, CloseIcon } from 'tdesign-icons-vue-next';
import { Button } from 'tdesign-vue-next/es/button';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { Textarea } from 'tdesign-vue-next/es/textarea';
import { t } from '@/i18n';
import { useAi } from '@/composables/useAi';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import type { Proposal } from '@/composables/useReview';
import { endpoint, needsKey, prepare, type Target } from '@/services/ai';
import { notifySuccess } from '@/utils/notifications';
import { Select } from 'tdesign-vue-next/es/select';
import Result from './Result';
import './ai.css';

interface Output {
  proposal?: Proposal;
  text: string;
  source: string;
  target: Target;
  markdown: string;
  revision: number;
  range: NonNullable<ReturnType<ClientEditor['captureRange']>>;
}

export default defineComponent({
  props: { editor: { type: Object as PropType<ClientEditor>, required: true } },
  emits: { review: (_proposal: Proposal) => true },
  setup(props, { emit }) {
    const { editor } = props;
    const ai = useAi();
    const list = computed(() => [...ai.preferences.value.builtins, ...ai.preferences.value.skills]);
    const active = ref(0);
    const skill = computed(() => list.value[active.value]);
    const mode = computed(() => skill.value?.mode);
    const instruction = ref('');
    const result = shallowRef<Output>();
    const error = ref('');
    const selected = ref(false);
    const whole = ref(true);
    const disabled = computed(() => editor.switching.value || editor.activeViewMode.value === 'previewOnly');
    let controller: AbortController | undefined;
    function stop() {
      controller?.abort();
      controller = undefined;
      ai.busy.value = false;
    }
    function clear() {
      stop();
      result.value = undefined;
      error.value = '';
    }
    function updateSelection() {
      if (editor.switching.value || !ai.visible.value || result.value || ai.busy.value) return;
      const has = !!editor.captureRange()?.selection;
      if (has !== selected.value) {
        selected.value = has;
        whole.value = !has;
      }
    }
    function selectionChanged() {
      if (mode.value === 'polish' && document.activeElement?.closest('#markdown-editor, #milkdown-editor'))
        updateSelection();
    }
    function choose(index: number) {
      clear();
      active.value = index;
      instruction.value = '';
      updateSelection();
      whole.value = !selected.value;
    }
    onMounted(() => {
      updateSelection();
      document.addEventListener('selectionchange', selectionChanged);
    });
    onUnmounted(() => {
      clear();
      document.removeEventListener('selectionchange', selectionChanged);
    });
    watch(
      ai.revision,
      () => {
        clear();
        selected.value = false;
        whole.value = true;
      },
      { flush: 'sync' },
    );
    watch(
      list,
      (items, previous) => {
        if (previous && JSON.stringify(previous) === JSON.stringify(items)) return;
        const current = previous?.[active.value];
        if (current && active.value >= 3)
          active.value = items.findIndex((s) => s.name === current.name && s.mode === current.mode);
        if (items[active.value]?.enabled === false || !items[active.value])
          choose(items.findIndex((s) => s.enabled !== false));
        else clear();
      },
      { immediate: true },
    );
    watch(ai.modelEnabled, () => clear());
    watch(ai.config, (config, old) => {
      if (config.endpoint !== old.endpoint || config.model !== old.model || config.protocol !== old.protocol) clear();
    });
    async function run() {
      clear();
      if (!ai.modelEnabled.value || !ai.config.value.model || needsKey(ai.config.value)) {
        ai.open('ai');
        return;
      }
      if (editor.switching.value || !skill.value || skill.value.enabled === false) return;
      const current = new AbortController();
      controller = current;
      const timeout = setTimeout(() => {
        if (controller === current) {
          current.abort(new DOMException('Timeout', 'TimeoutError'));
          stop();
          error.value = t('ai.timeout');
        }
      }, 120000);
      try {
        const markdown = editor.getMarkdown();
        const range = editor.captureRange();
        if (!range) throw new Error(t('ai.notReady'));
        if (mode.value === 'polish' && !whole.value && !range.selection) throw new Error(t('ai.selectedHint'));
        const { target, messages } = prepare(skill.value, instruction.value, markdown, range.selection, whole.value);
        const revision = ai.revision.value;
        ai.busy.value = true;
        const text = await ai.requests.run(ai.config.value, messages, current.signal);
        if (current.signal.aborted || revision !== ai.revision.value) return;
        let proposal: Proposal | undefined;
        if (target === 'selection' || target === 'document') {
          const projection = target === 'selection' ? range.propose(text) : { before: markdown, after: text };
          proposal = {
            ...projection,
            markdown,
            selection: target === 'selection',
            instruction: instruction.value || skill.value.name,
          };
        }
        result.value = {
          proposal,
          text,
          source: target === 'selection' ? range.selection : markdown,
          target,
          markdown,
          revision,
          range,
        };
        if (proposal && ai.visible.value) emit('review', proposal);
      } catch (e) {
        if (!current.signal.aborted) error.value = e instanceof Error ? e.message : String(e);
      } finally {
        clearTimeout(timeout);
        if (controller === current) stop();
      }
    }
    function apply() {
      const output = result.value;
      if (output?.proposal) {
        emit('review', output.proposal);
        return;
      }
      void editor
        .run(async () => {
          if (!ai.visible.value || !output || output !== result.value || output.target === 'preview' || disabled.value)
            return;
          if (output.revision !== ai.revision.value || editor.getMarkdown() !== output.markdown) {
            error.value = t('ai.stale');
            return;
          }
          output.range.apply(output.target, output.text);
          editor.getMarkdown();
          clear();
          editor.focus();
          notifySuccess(t('ai.inserted'));
        })
        .catch(() => {
          error.value = t('ai.incomplete');
        });
    }
    function main() {
      const writing = mode.value === 'write';
      const summary = mode.value === 'summary';
      const output = result.value;
      const host =
        ai.modelEnabled.value && ai.config.value.model && !needsKey(ai.config.value)
          ? endpoint(ai.config.value).host
          : '';
      const scope = t(summary || whole.value ? 'ai.document' : 'ai.selection');
      const icons = [<Edit1Icon />, <AiEdit1Icon />, <FileSearchIcon />];
      const notice = writing ? t('ai.only', { host }) : t('ai.send', { host, scope });
      const intro = summary ? 'ai.summaryIntro' : 'ai.intro';
      return (
        <>
          <nav class="ai-tabs">
            {list.value.slice(0, 3).map(
              ({ mode: id, name, enabled }, i) =>
                enabled !== false && (
                  <Button
                    key={id}
                    icon={() => icons[i]}
                    variant="text"
                    aria-pressed={active.value === i}
                    onClick={() => choose(i)}
                  >
                    {id === 'summary' && name === t('ai.summary') ? t('ai.summaryTab') : name}
                  </Button>
                ),
            )}
          </nav>
          {list.value.slice(3).some((s) => s.enabled !== false) && (
            <Select
              placeholder={t('ai.skills')}
              aria-label={t('ai.skills')}
              value={active.value >= 3 ? active.value : undefined}
              options={list.value
                .map((s, i) => ({ label: s.name, value: i }))
                .filter((o) => o.value >= 3 && list.value[o.value].enabled !== false)}
              onChange={(v) => choose(Number(v))}
            />
          )}
          {mode.value === 'polish' && (
            <div class="ai-row">
              <small>{t('ai.scope')}</small>
              <RadioGroup
                theme="button"
                size="small"
                variant="default-filled"
                value={Number(whole.value)}
                options={[
                  { label: t('ai.selection'), value: 0 },
                  { label: t('ai.document'), value: 1 },
                ]}
                onChange={(v) => {
                  clear();
                  whole.value = v === 1;
                }}
              />
            </div>
          )}
          <section class="ai-compose">
            <Textarea
              autosize={{ minRows: 2, maxRows: 8 }}
              value={instruction.value}
              placeholder={t(writing ? 'ai.requirements' : 'ai.extra')}
              aria-label={t(writing ? 'ai.requirements' : 'ai.extra')}
              onChange={(v) => {
                clear();
                instruction.value = String(v);
              }}
            />
            <div class="ai-row">
              <small>{host ? notice : t('ai.configure')}</small>
              {ai.busy.value ? (
                <Button variant="outline" onClick={stop}>
                  {t('ai.stop')}
                </Button>
              ) : (
                <Button
                  theme="primary"
                  icon={() => <AiIcon />}
                  disabled={editor.switching.value}
                  onClick={() => void run()}
                >
                  {t('ai.run')}
                </Button>
              )}
            </div>
          </section>
          {error.value && <div role="alert">{error.value}</div>}
          {disabled.value && writing && <small>{t('ai.notReady')}</small>}
          {output ? (
            <Result
              target={output.target}
              source={output.source}
              text={output.text}
              selected={!!output.range.selection}
              disabled={(disabled.value && writing) || output.markdown !== editor.content.value}
              onApply={apply}
              onAgain={run}
            />
          ) : (
            <small role="status">{t(ai.busy.value ? 'ai.processing' : intro)}</small>
          )}
          {output && output.markdown !== editor.content.value && <small>{t('ai.stale')}</small>}
        </>
      );
    }
    return () => (
      <aside class="ai-panel" aria-label={t('ai.title')}>
        <div class="ai-row ai-head">
          <span class="ai-brand">
            <AiIcon />
          </span>
          <strong>{t('ai.title')}</strong>
          <Button
            size="small"
            variant="text"
            onClick={() => {
              stop();
              ai.open('skills');
            }}
          >
            {t('settings.skills')}
          </Button>
          <Button
            shape="square"
            variant="text"
            aria-label={t('ai.model')}
            {...{ title: t('ai.model') }}
            onClick={() => {
              stop();
              ai.open('ai');
            }}
          >
            <SettingIcon />
          </Button>
          <Button
            shape="square"
            variant="text"
            aria-label={t('common.close')}
            onClick={() => {
              ai.visible.value = false;
            }}
          >
            <CloseIcon />
          </Button>
        </div>
        {skill.value ? (
          main()
        ) : (
          <Button variant="outline" onClick={() => ai.open('skills')}>
            {t('ai.enableSkill')}
          </Button>
        )}
      </aside>
    );
  },
});

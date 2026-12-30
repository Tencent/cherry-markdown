import { h, defineComponent, type PropType } from 'vue';
import { Loading } from 'tdesign-vue-next/es/loading';
import { RadioGroup, RadioButton } from 'tdesign-vue-next/es/radio';
import { Button } from 'tdesign-vue-next/es/button';
import { AiEdit1Icon, Edit1Icon, FileSearchIcon, ChevronRightIcon } from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import { useAi } from '@/composables/useAi';
import { needsKey } from '@/services/ai/protocol';
import { type Mode } from '@/services/ai/skills';

export const AssistantTabs = defineComponent({
  props: { running: Object as PropType<Set<Mode>>, mode: String as PropType<Mode> },
  emits: { choose: (_mode: Mode) => true },
  setup(props, { emit }) {
    const ai = useAi();
    const icons = { write: Edit1Icon, polish: AiEdit1Icon, summary: FileSearchIcon };
    return () => (
      <RadioGroup
        class="ai-tabs"
        theme="button"
        variant="default-filled"
        value={props.mode}
        onChange={(value) => emit('choose', value as Mode)}
      >
        {ai.preferences.value.builtins.map(({ mode }) => (
          <RadioButton key={mode} value={mode}>
            {props.running?.has(mode) ? <Loading size="14px" /> : h(icons[mode])}
            <span>{t(mode === 'summary' ? 'ai.summaryTab' : `ai.${mode}`)}</span>
          </RadioButton>
        ))}
      </RadioGroup>
    );
  },
});
export const ModelShortcut = defineComponent({
  setup() {
    const ai = useAi();
    return () => {
      const config = ai.config.value;
      const ready = ai.modelEnabled.value && config.model && !needsKey(config);
      const caption = ready ? [config.model, t(`ai.effort.${config.effort ?? 'auto'}`)].join(' · ') : t('ai.configure');
      return (
        <Button
          class="ai-model-shortcut"
          aria-label={t('ai.model')}
          variant="text"
          size="small"
          onClick={() => ai.open('ai')}
        >
          <i class="ai-dot" data-result={ready ? ai.requests.status(config) : undefined} />
          <span>{caption}</span>
          <ChevronRightIcon />
        </Button>
      );
    };
  },
});

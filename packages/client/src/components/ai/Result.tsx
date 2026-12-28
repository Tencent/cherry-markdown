import { computed, defineComponent, ref, type PropType } from 'vue';
import { changes, preview } from '@/services/aiPreview';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { Button } from 'tdesign-vue-next/es/button';
import { t } from '@/i18n';
import { notifySuccess, notifyWarning } from '@/utils/notifications';
import type { Target } from '@/services/ai';

export default defineComponent({
  props: {
    target: { type: String as PropType<Target>, required: true },
    source: { type: String, required: true },
    text: { type: String, required: true },
    selected: Boolean,
    disabled: Boolean,
  },
  emits: ['apply', 'again'],
  setup(props, { emit }) {
    const alternate = ref(false);
    const diff = computed(() => changes(props.source, props.text));
    const html = computed(() => preview(props.text));
    async function copy() {
      try {
        await navigator.clipboard.writeText(props.text);
        notifySuccess(t('ai.copied'));
      } catch {
        notifyWarning(t('ai.copyFail'));
      }
    }
    return () => {
      const write = props.target === 'insert';
      const summary = props.target === 'preview';
      const insertLabel = props.selected ? 'ai.after' : 'ai.insert';
      const replaceLabel = 'review.open';
      // Large comparisons run exclusively in the review worker.
      const compact = props.source.length + props.text.length < 4096;
      const showDiff = !write && !summary && compact && !alternate.value;
      const raw = write && alternate.value;
      const labels = write ? [t('ai.preview'), 'Markdown'] : [t('ai.diff'), t('ai.clean')];
      return (
        <section class="ai-sheet">
          <div class="ai-row">
            <strong>{t(summary ? 'ai.summaryHead' : 'ai.result')}</strong>
            {!summary && (write || compact) && (
              <RadioGroup
                theme="button"
                variant="default-filled"
                size="small"
                value={Number(alternate.value)}
                options={labels.map((label, value) => ({ label, value }))}
                onChange={(v) => (alternate.value = v === 1)}
              />
            )}
          </div>
          {showDiff && (
            <div class="ai-text">
              <div class="ai-legend">
                <del>{t('ai.remove')}</del> <ins>{t('ai.add')}</ins>
              </div>
              {diff.value.map(({ type, text }) => {
                if (type === 'delete') return <del>{text}</del>;
                if (type === 'insert') return <ins>{text}</ins>;
                return text;
              })}
            </div>
          )}
          {raw && <div class="ai-text">{props.text}</div>}
          {!showDiff && !raw && <div class="ai-markdown" innerHTML={html.value} />}
          <div class="ai-row ai-actions">
            <Button size="small" variant="text" onClick={() => void copy()}>
              {t('ai.copy')}
            </Button>
            <Button size="small" variant="text" onClick={() => emit('again')}>
              {t('ai.again')}
            </Button>
            {!summary && (
              <Button theme="primary" disabled={props.disabled} onClick={() => emit('apply')}>
                {t(write ? insertLabel : replaceLabel)}
              </Button>
            )}
          </div>
        </section>
      );
    };
  },
});

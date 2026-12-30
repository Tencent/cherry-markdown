import { computed, defineComponent, ref, type PropType } from 'vue';
import { changes } from '@/services/review';
import { renderResult } from '@/adapters/cherry/renderResult';
import { codeAppearance } from '@/adapters/cherry/renderOptions';
import { currentTheme } from '@/services/theme';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { Button } from 'tdesign-vue-next/es/button';
import { t } from '@/i18n';
import { notifySuccess, notifyWarning } from '@/utils/notifications';
import type { Target } from '@/services/ai/skills';

export default defineComponent({
  props: {
    target: { type: String as PropType<Target>, required: true },
    source: { type: String, required: true },
    text: { type: String, required: true },
    canPolish: Boolean,
    canAgain: Boolean,
    disabled: Boolean,
  },
  emits: ['polish', 'again'],
  setup(props, { emit, slots }) {
    const alternate = ref(false);
    const diff = computed(() => changes(props.source, props.text));
    const html = computed(() => renderResult(props.text));
    const links = computed(() => {
      const found = new Map<number, { line: number; from: number; to: number; advice: string }>();
      for (const advice of props.text.split('\n')) {
        const quote = advice.match(/「([^」]{4,160})」/)?.[1];
        if (!quote) continue;
        const from = props.source.indexOf(quote);
        if (from < 0 || props.source.lastIndexOf(quote) !== from) continue;
        const line = props.source.slice(0, from).split('\n').length;
        found.set(line, { from, to: from + quote.length, line, advice });
        if (found.size === 6) break;
      }
      return Array.from(found.values());
    });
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
      // Large comparisons run exclusively in the review worker.
      const compact = props.source.length + props.text.length < 4096;
      const showDiff = !write && !summary && compact && !alternate.value;
      const raw = write && alternate.value;
      const labels = write ? [t('ai.preview'), t('ai.sourceCode')] : [t('ai.diff'), t('ai.clean')];
      return (
        <section class="ai-sheet">
          <div class="ai-row">
            <strong>{t(summary ? 'ai.summaryHead' : 'ai.result')}</strong>
            {slots.versions?.()}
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
          <div class="ai-scroll">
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
            {!showDiff && !raw && (
              <div
                class={['cherry', 'ai-preview', `theme__${currentTheme.value}`]}
                data-code-block-theme={codeAppearance.value.theme}
                data-inline-code-theme="red"
                data-code-wrap={codeAppearance.value.wrap ? 'wrap' : 'nowrap'}
              >
                <div
                  class={['cherry-markdown', 'ai-markdown', `theme__${currentTheme.value}`]}
                  innerHTML={html.value}
                />
              </div>
            )}
          </div>
          <div class="ai-row ai-actions">
            <Button size="small" variant="outline" onClick={() => void copy()}>
              {t('ai.copy')}
            </Button>
            {props.canAgain && (
              <Button size="small" variant="outline" onClick={() => emit('again')}>
                {t('ai.again')}
              </Button>
            )}
            {summary &&
              props.canPolish &&
              !props.disabled &&
              links.value.map(({ line, from, to, advice }) => (
                <Button size="small" variant="outline" onClick={() => emit('polish', from, to, advice)}>
                  {t('ai.locate', { line })}
                </Button>
              ))}
          </div>
          {slots.status?.()}
        </section>
      );
    };
  },
});

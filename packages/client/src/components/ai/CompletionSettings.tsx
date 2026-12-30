import { computed, defineComponent, ref, onBeforeUnmount } from 'vue';
import { Slider } from 'tdesign-vue-next/es/slider';
import { Switch } from 'tdesign-vue-next/es/switch';
import { Button } from 'tdesign-vue-next/es/button';
import { modelIssue, ranges } from '@/services/aiSettings';
import { t } from '@/i18n';
import { useSettingsDraft } from '../settings/useSettingsSession';
export default defineComponent({
  setup() {
    const settings = useSettingsDraft();
    const draft = computed(() => settings.ai);
    const waiting = ref(false);
    let timer: ReturnType<typeof setTimeout>;
    function replay() {
      clearTimeout(timer);
      waiting.value = true;
      timer = setTimeout(() => (waiting.value = false), draft.value.completion.delay);
    }
    onBeforeUnmount(() => clearTimeout(timer));
    function completion() {
      const { completion: c, config } = draft.value;
      const { credential } = settings;
      const ready =
        draft.value.modelEnabled &&
        !credential.checking &&
        credential.change !== 'delete' &&
        !modelIssue(config, credential.input, credential.change === 'replace');
      let host = '';
      try {
        host = new URL(config.endpoint).host;
      } catch {
        host = '';
      }
      return (
        <div class="settings-form ai-settings">
          <div class="ai-settings-row">
            <strong>{t('ai.enable')}</strong>
            <Switch
              aria-label={t('ai.enable')}
              disabled={!ready}
              value={ready && c.enabled}
              onChange={(v) => (c.enabled = !!v)}
            />
          </div>
          {!ready && <small>{t('ai.configure')}</small>}
          <div class="ai-settings-sample">
            <header class="ai-settings-row">
              <small>
                {t('ai.sampleTitle')} · {config.model}
              </small>
              <Button size="small" variant="text" disabled={!ready || !c.enabled} onClick={replay}>
                {t('ai.replay')}
              </Button>
            </header>
            <div>
              {t('ai.sample')}
              <i />
              {ready && c.enabled && !waiting.value && (
                <span class="ai-ghost">{t('ai.suggestion').slice(0, c.length)}</span>
              )}
            </div>
            <small>
              {ready && c.enabled ? (
                <>
                  <kbd>Tab</kbd> {t('ai.accept')}　<kbd>Esc</kbd> {t('ai.ignore')}
                </>
              ) : (
                t('ai.ghostOff')
              )}
            </small>
          </div>
          {(Object.keys(ranges) as (keyof typeof ranges)[]).map((k) => {
            const [min, max, step] = ranges[k];
            return (
              <div key={k} class="settings-field">
                <div class="ai-settings-row">
                  <span>{t(`ai.${k}`)}</span>
                  <b>
                    {c[k]} {t(k === 'delay' ? 'ai.ms' : 'ai.chars')}
                  </b>
                </div>
                <Slider
                  aria-label={t(`ai.${k}`)}
                  min={min}
                  max={max}
                  step={step}
                  disabled={!ready || !c.enabled}
                  value={c[k]}
                  onChange={(v) => (c[k] = Number(v))}
                />
              </div>
            );
          })}
          <div class="ai-settings-row">
            {t('ai.code')}
            <Switch
              aria-label={t('ai.code')}
              disabled={!ready || !c.enabled}
              value={c.code}
              onChange={(v) => (c.code = !!v)}
            />
          </div>
          {ready && c.enabled && (
            <small>
              {config.model && host ? t('ai.privacy', { host, delay: c.delay, context: c.context }) : t('ai.configure')}
            </small>
          )}
        </div>
      );
    }
    return completion;
  },
});

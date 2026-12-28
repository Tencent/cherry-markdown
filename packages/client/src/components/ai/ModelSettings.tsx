import { efforts, type Effort } from '@/services/reasoning';
import { createModelStatus } from '@/composables/modelStatus';
import { defineComponent, computed, ref, watch, onBeforeUnmount } from 'vue';
import { Input } from 'tdesign-vue-next/es/input';
import { Select } from 'tdesign-vue-next/es/select';
import { Slider } from 'tdesign-vue-next/es/slider';
import { Button } from 'tdesign-vue-next/es/button';
import { Switch } from 'tdesign-vue-next/es/switch';
import { LockOnIcon } from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import { endpoint, hasCredential, listModels, services, type Protocol } from '@/services/ai';
import { modelIssue, newConfig, ranges } from '@/services/aiSettings';
import { useAi } from '@/composables/useAi';
import { useSettingsDraft } from '../settings/useSettingsSession';

export default defineComponent({
  setup() {
    const ai = useAi();
    const settings = useSettingsDraft();
    const draft = computed(() => settings.ai);
    const tab = ref<'model' | 'ghost'>('model');
    const testing = ref(false);
    const error = ref('');
    const success = ref(false);
    let request: AbortController | undefined;
    function reset() {
      request?.abort();
      request = undefined;
      testing.value = false;
      error.value = '';
      success.value = false;
    }
    watch(() => draft.value.config, reset, { deep: true, flush: 'sync' });
    const vaultError = ref('');
    const retry = ref(0);
    watch(
      [() => draft.value.config.protocol, () => draft.value.config.endpoint, () => draft.value.config.exact, retry],
      (_, __, cleanup) => {
        const { credential } = settings;
        const { config } = draft.value;
        credential.change = 'keep';
        credential.input = '';
        vaultError.value = '';
        reset();
        let live = true;
        credential.checking = true;
        async function checkCredential() {
          try {
            endpoint({ ...config, model: 'probe' });
            const stored = await hasCredential(config);
            if (live) {
              if (config.hasKey && !stored) {
                draft.value.modelEnabled = false;
                draft.value.completion.enabled = false;
              }
              config.hasKey = stored;
            }
          } catch (e) {
            if (live)
              vaultError.value = e instanceof Error && e.message === t('ai.invalid') ? e.message : t('ai.vaultError');
          } finally {
            if (live) credential.checking = false;
          }
        }
        const timer = setTimeout(() => void checkCredential(), 220);
        cleanup(() => {
          live = false;
          clearTimeout(timer);
          credential.checking = false;
        });
      },
      { immediate: true, flush: 'sync' },
    );
    watch(
      () => [settings.credential.input, settings.credential.change],
      () => {
        settings.keyTests = createModelStatus();
        reset();
      },
      { flush: 'sync' },
    );
    const requests = computed(() => (settings.credential.input.trim() ? settings.keyTests : ai.requests));
    onBeforeUnmount(reset);
    function credentialField() {
      const c = settings.credential;
      const saved = draft.value.config.hasKey;
      const cancel = () => {
        c.change = 'keep';
        c.input = '';
      };
      if (c.checking) return <small role="status">{t('ai.checkingKey')}</small>;
      if (vaultError.value)
        return (
          <div class="ai-settings-row">
            <small role="alert">{vaultError.value}</small>
            <Button variant="outline" size="small" onClick={() => (retry.value += 1)}>
              {t('ai.retryKey')}
            </Button>
          </div>
        );
      if (c.change === 'delete')
        return (
          <div class="ai-settings-row">
            <small role="status">{t('ai.pendingDelete')}</small>
            <Button size="small" variant="outline" onClick={cancel}>
              {t('common.cancel')}
            </Button>
          </div>
        );
      if (saved && c.change === 'keep')
        return (
          <div class="ai-settings-row ai-credential">
            <span>
              <LockOnIcon />
              {t('ai.savedKey')}
            </span>
            <Button size="small" variant="outline" onClick={() => (c.change = 'replace')}>
              {t('ai.replaceKey')}
            </Button>
            <Button size="small" theme="danger" variant="text" onClick={() => (c.change = 'delete')}>
              {t('ai.deleteKey')}
            </Button>
          </div>
        );
      return (
        <>
          <div class="ai-settings-row">
            <Input
              class="ai-key-input"
              type="password"
              autocomplete="new-password"
              aria-label={t('ai.key')}
              placeholder={t('ai.newKey')}
              value={c.input}
              onChange={(v) => (c.input = String(v))}
            />
            {saved && (
              <Button variant="outline" size="small" onClick={cancel}>
                {t('common.cancel')}
              </Button>
            )}
          </div>
          <small>{t('ai.keyHint')}</small>
        </>
      );
    }
    async function test() {
      reset();
      const controller = new AbortController();
      request = controller;
      testing.value = true;
      const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), 20000);
      try {
        await requests.value.run(
          { ...draft.value.config },
          [{ role: 'user', content: 'Reply only with OK.' }],
          controller.signal,
          { testKey: settings.credential.input.trim() || undefined },
        );
        if (request === controller) success.value = true;
      } catch (e) {
        if (request === controller)
          error.value = controller.signal.aborted ? t('ai.timeout') : String(e instanceof Error ? e.message : e);
      } finally {
        clearTimeout(timer);
        if (request === controller) testing.value = false;
      }
    }
    const models = ref<string[]>([]);
    const manual = ref(true);
    const listing = ref(false);
    const listFailed = ref(false);
    const expanded = ref(false);
    let version = 0;
    function resetCatalog() {
      version += 1;
      models.value = [];
      manual.value = true;
      expanded.value = false;
      listing.value = false;
      listFailed.value = false;
    }
    watch(
      [
        () => draft.value.config,
        () => draft.value.config.endpoint,
        () => settings.credential.input,
        () => settings.credential.change,
      ],
      resetCatalog,
      { flush: 'sync' },
    );
    onBeforeUnmount(resetCatalog);
    async function fetchModels() {
      version += 1;
      const id = version;
      listing.value = true;
      listFailed.value = false;
      try {
        const ids = await listModels(draft.value.config, settings.credential.input);
        if (id !== version) return;
        models.value = ids;
        manual.value = false;
        expanded.value = true;
      } catch {
        if (id === version) listFailed.value = true;
      } finally {
        if (id === version) listing.value = false;
      }
    }
    function modelFields() {
      const { config } = draft.value;
      const { credential } = settings;
      const levels = efforts(config);
      let supportLabel: 'ai.supported' | 'ai.unsupported' | 'ai.unknown' = 'ai.unknown';
      if (levels) supportLabel = levels.length ? 'ai.supported' : 'ai.unsupported';
      const selectModel = (name: string) => {
        if (config.model !== name) config.effort = undefined;
        config.model = name;
        if (!name.trim()) {
          draft.value.modelEnabled = false;
          draft.value.completion.enabled = false;
        }
      };
      const blocked =
        credential.checking ||
        !!vaultError.value ||
        credential.change === 'delete' ||
        !!modelIssue({ ...config, model: 'probe' }, credential.input, credential.change === 'replace');
      return (
        <>
          <div class="settings-field">
            <div class="ai-settings-row">
              <span>{t('ai.modelName')}</span>
              {!!models.value.length && (
                <Button
                  size="small"
                  variant="text"
                  onClick={() => {
                    manual.value = !manual.value;
                    expanded.value = !manual.value;
                  }}
                >
                  {t(manual.value ? 'ai.pickModel' : 'ai.typeModel')}
                </Button>
              )}
            </div>
            <div class="ai-settings-row ai-model-picker">
              {manual.value ? (
                <Input aria-label={t('ai.modelName')} value={config.model} onChange={(v) => selectModel(String(v))} />
              ) : (
                <Select
                  aria-label={t('ai.modelName')}
                  filterable
                  value={config.model}
                  options={models.value.map((value) => ({ value, label: value }))}
                  popupVisible={expanded.value}
                  onPopupVisibleChange={(v) => (expanded.value = v)}
                  onChange={(v) => {
                    selectModel(String(v));
                    expanded.value = false;
                  }}
                />
              )}
              <Button
                size="medium"
                variant="outline"
                loading={listing.value}
                disabled={blocked}
                onClick={() => void fetchModels()}
              >
                {t(models.value.length ? 'ai.refreshModels' : 'ai.fetchModels')}
              </Button>
            </div>
            {listFailed.value && <small role="alert">{t('ai.listFailed')}</small>}
          </div>
          {!!config.model.trim() && (
            <div class="settings-field">
              <div class="ai-settings-row">
                <span>{t('ai.thinking')}</span>
                <small>{t(supportLabel)}</small>
              </div>
              {!!levels?.length && (
                <Select
                  aria-label={t('ai.thinking')}
                  value={config.effort ?? 'auto'}
                  options={(['auto', ...levels] as const).map((value) => ({ value, label: t(`ai.effort.${value}`) }))}
                  onChange={(v) => (config.effort = v === 'auto' ? undefined : (v as Effort))}
                />
              )}
              {config.protocol === 'tokenhub' && config.model.trim() === 'hy4-flash' && (
                <small>{t('ai.fastInline')}</small>
              )}
            </div>
          )}
        </>
      );
    }
    function protocolName(protocol: Protocol) {
      return protocol === 'openai' || protocol === 'tokenhub' ? t(`ai.${protocol}`) : services[protocol].name;
    }
    const issue = computed(() => {
      const { credential } = settings;
      if (credential.change === 'delete') return t('ai.pendingDelete');
      if (credential.checking) return t('ai.checkingKey');
      return vaultError.value || modelIssue(draft.value.config, credential.input, credential.change === 'replace');
    });
    const available = computed(() => draft.value.modelEnabled && !issue.value);
    function modelStatus() {
      const { config, modelEnabled } = draft.value;
      const saved = ai.config.value;
      if (settings.credential.change === 'delete') return t('ai.pendingOff');
      if (issue.value && !settings.credential.checking) return [t('ai.modelOff'), issue.value].join(' · ');
      if (!modelEnabled) {
        return t(ai.modelEnabled.value ? 'ai.pendingOff' : 'ai.modelOff');
      }
      const active =
        ai.modelEnabled.value &&
        saved.protocol === config.protocol &&
        saved.endpoint === config.endpoint &&
        saved.model === config.model.trim();
      return [t(active ? 'ai.modelOn' : 'ai.pendingOn'), protocolName(config.protocol), config.model.trim()]
        .filter(Boolean)
        .join(' · ');
    }
    function model() {
      const { config } = draft.value;
      const status = modelStatus();
      const protocols = Object.keys(services) as Protocol[];
      return (
        <div class="settings-form">
          <div class="settings-field">
            <div class="ai-settings-row ai-protocol-row">
              <span>{t('ai.protocol')}</span>
              <span role="status" title={status} data-result={issue.value ? undefined : requests.value.status(config)}>
                {status}
              </span>
              <Switch
                aria-label={t('ai.enableModel')}
                disabled={!!issue.value}
                value={available.value || (settings.credential.checking && draft.value.modelEnabled)}
                onChange={(value) => {
                  draft.value.modelEnabled = !!value;
                  if (!value) draft.value.completion.enabled = false;
                }}
              />
            </div>
            <Select
              aria-label={t('ai.protocol')}
              value={config.protocol}
              options={protocols.map((value) => ({
                value,
                label: protocolName(value),
              }))}
              onChange={(v) => {
                if (v !== config.protocol) {
                  draft.value.modelEnabled = v === ai.config.value.protocol && ai.modelEnabled.value;
                  draft.value.config =
                    v === ai.config.value.protocol ? { ...ai.config.value } : newConfig(v as Protocol);
                  draft.value.completion.enabled = false;
                }
              }}
            />
            <small>{t(`ai.${config.protocol}Hint`)}</small>
          </div>
          <label class="settings-field">
            {t(config.exact ? 'ai.fullUrl' : 'ai.endpoint')}
            <Input
              value={config.endpoint}
              readonly={config.protocol === 'tokenhub'}
              placeholder={services[config.protocol].base}
              onChange={(v) => {
                config.endpoint = String(v);
                draft.value.modelEnabled = false;
                config.hasKey = false;
                draft.value.completion.enabled = false;
              }}
            />
          </label>
          <div class="settings-field">
            {t('ai.key')}
            {credentialField()}
          </div>
          {modelFields()}
          <div class="ai-settings-help">
            <LockOnIcon />
            {t('ai.shared')}
          </div>
          <div class="ai-settings-row">
            <Button variant="outline" disabled={!!issue.value} loading={testing.value} onClick={() => void test()}>
              {t('ai.test')}
            </Button>
            <span role="status" class={['settings-test-result', error.value ? 'err' : 'ok']}>
              {success.value ? t('ai.connected') : error.value}
            </span>
          </div>
        </div>
      );
    }
    function completion() {
      const { completion: c, config } = draft.value;
      const ready = available.value;
      let host = '';
      try {
        host = new URL(config.endpoint).host;
      } catch {
        host = '';
      }
      return (
        <div class="settings-form">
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
            <div>
              {t('ai.sample')}
              <i />
              {c.enabled && <span class="ai-ghost">{t('ai.suggestion').slice(0, c.length)}</span>}
            </div>
            <small>
              {c.enabled ? (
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
                  disabled={!c.enabled}
                  value={c[k]}
                  onChange={(v) => (c[k] = Number(v))}
                />
              </div>
            );
          })}
          <div class="ai-settings-row">
            {t('ai.code')}
            <Switch aria-label={t('ai.code')} disabled={!c.enabled} value={c.code} onChange={(v) => (c.code = !!v)} />
          </div>
          {c.enabled && (
            <small>
              {config.model && host ? t('ai.privacy', { host, delay: c.delay, context: c.context }) : t('ai.configure')}
            </small>
          )}
        </div>
      );
    }
    return () => (
      <section class="ai-settings">
        <div class="ai-settings-tabs">
          {(['model', 'ghost'] as const).map((k) => (
            <Button key={k} variant="text" aria-pressed={tab.value === k} onClick={() => (tab.value = k)}>
              {t(`ai.${k}`)}
            </Button>
          ))}
        </div>
        {tab.value === 'model' ? model() : completion()}
      </section>
    );
  },
});

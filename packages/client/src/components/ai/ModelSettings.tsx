import { efforts, type Effort } from '@/services/reasoning';
import { createModelStatus } from '@/composables/modelStatus';
import { defineComponent, computed, ref, watch, onBeforeUnmount } from 'vue';
import { Input } from 'tdesign-vue-next/es/input';
import { Popconfirm } from 'tdesign-vue-next/es/popconfirm';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import { Popup } from 'tdesign-vue-next/es/popup';
import { Select, Option } from 'tdesign-vue-next/es/select';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { Tag } from 'tdesign-vue-next/es/tag';
import { Button } from 'tdesign-vue-next/es/button';
import { Switch } from 'tdesign-vue-next/es/switch';
import { LockOnIcon, AiIcon, InfoCircleIcon } from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import { notifyWarning } from '@/utils/notifications';
import { endpoint, hasCredential, listModels, services, type Protocol, type OutputMode } from '@/services/ai';
import { changeModel, modelIssue, newConfig } from '@/services/aiSettings';
import { useAi } from '@/composables/useAi';
import { useSettingsDraft } from '../settings/useSettingsSession';

export default defineComponent({
  setup() {
    const ai = useAi();
    const settings = useSettingsDraft();
    const draft = computed(() => settings.ai);
    const first = ref<number>();
    const elapsed = ref(0);
    const testing = ref(false);
    const error = ref('');
    const success = ref(false);
    let request: AbortController | undefined;
    function reset() {
      request?.abort();
      request = undefined;
      testing.value = false;
      first.value = undefined;
      elapsed.value = 0;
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
              {t('ai.undoDeleteKey')}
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
            <Popconfirm
              theme="danger"
              placement="bottom-right"
              content={t('ai.confirmDeleteKey')}
              confirmBtn={{ content: t('ai.confirmDelete'), theme: 'danger' }}
              cancelBtn={t('common.cancel')}
              onConfirm={() => {
                c.change = 'delete';
              }}
            >
              <Button size="small" theme="danger" variant="text">
                {t('ai.deleteKey')}
              </Button>
            </Popconfirm>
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
      const start = performance.now();
      const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), 120000);
      try {
        await requests.value.run(
          { ...draft.value.config },
          [{ role: 'user', content: 'Reply only with OK.' }],
          controller.signal,
          {
            testKey: settings.credential.input.trim() || undefined,
            onDelta: (text) => {
              if (text && request === controller) first.value ??= performance.now() - start;
            },
          },
        );
        if (request === controller) success.value = true;
      } catch (e) {
        if (request === controller)
          error.value = controller.signal.aborted ? t('ai.timeout') : String(e instanceof Error ? e.message : e);
      } finally {
        clearTimeout(timer);
        if (request === controller) {
          testing.value = false;
          elapsed.value = performance.now() - start;
        }
      }
    }
    const models = ref<string[]>([]);
    const listing = ref(false);
    const listError = ref<'ai.listUnsupported' | 'ai.listFailed'>();
    const expanded = ref(false);
    let version = 0;
    function resetCatalog() {
      version += 1;
      models.value = [];
      expanded.value = false;
      listing.value = false;
      listError.value = undefined;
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
      listError.value = undefined;
      try {
        const ids = await listModels(draft.value.config, settings.credential.input);
        if (id !== version) return;
        models.value = ids;
        expanded.value = true;
      } catch (cause) {
        if (id === version) listError.value = cause === 'catalog_unsupported' ? 'ai.listUnsupported' : 'ai.listFailed';
      } finally {
        if (id === version) listing.value = false;
      }
    }
    function outputLabel(streamed: boolean | undefined, short = false) {
      if (streamed === undefined) return t('ai.checkingOutput');
      if (streamed) return t(short ? 'ai.outputVerified' : 'ai.streamOk');
      return t(short ? 'ai.output.full' : 'ai.streamFull');
    }
    function reasoningLabel(levels: Effort[] | undefined, short = false) {
      if (!levels) return t(short ? 'ai.capUnknown' : 'ai.unknown');
      if (!levels.length) return t(short ? 'ai.noThinking' : 'ai.unsupported');
      if (!short) return t(levels.includes('off') ? 'ai.supported' : 'ai.alwaysThink');
      return t(levels.filter((l) => l !== 'off').length > 1 ? 'ai.strength' : 'ai.compactThought');
    }
    function modelFields() {
      const { config } = draft.value;
      const { credential } = settings;

      const catalogSupported = !config.exact || /\/chat\/completions\/?$/.test(config.endpoint.trim());
      const required = modelIssue({ ...config, model: 'probe' }, credential.input, credential.change === 'replace');
      const selectModel = (name: string) => {
        if (config.model !== name) changeModel(draft.value, { ...config, model: name });
        if (!name.trim()) {
          draft.value.modelEnabled = false;
          draft.value.completion.enabled = false;
        }
      };
      const blocked =
        credential.checking || !!vaultError.value || credential.change === 'delete' || !!required || !catalogSupported;
      return (
        <>
          <div class="settings-field">
            <div class="ai-settings-row">
              <span>{t('ai.modelName')}</span>
            </div>
            <div class="ai-settings-row ai-model-picker">
              {!models.value.length ? (
                <Input aria-label={t('ai.modelName')} value={config.model} onChange={(v) => selectModel(String(v))} />
              ) : (
                <Select
                  aria-label={t('ai.modelName')}
                  filterable
                  creatable
                  value={config.model}
                  onCreate={(v) => selectModel(String(v))}
                  popupVisible={expanded.value}
                  onPopupVisibleChange={(v) => (expanded.value = v)}
                  onChange={(v) => {
                    selectModel(String(v));
                    expanded.value = false;
                  }}
                >
                  {models.value.map((value) => {
                    const c = { ...config, model: value };
                    const levels = efforts(c);
                    const observed = requests.value.observed(c);
                    return (
                      <Option key={value} value={value} label={value}>
                        <div class="ai-model-option">
                          <span title={value}>{value}</span>
                          <small>
                            {outputLabel(observed, true)} · {reasoningLabel(levels, true)}
                          </small>
                        </div>
                      </Option>
                    );
                  })}
                </Select>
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
            {!catalogSupported && <small>{t('ai.listUnsupported')}</small>}{' '}
            {catalogSupported && required && !credential.checking && <small>{required}</small>}
            {listError.value && <small role="alert">{t(listError.value)}</small>}
          </div>
          {!!config.model.trim() && capabilities()}
        </>
      );
    }
    function choices(
      label: string,
      value: string,
      options: { value: string; label: string }[],
      set: (v: string) => void,
    ) {
      const props = { value, options, onChange: (v: unknown) => set(String(v)) };
      return (
        <div class="ai-options">
          {options.length <= 4 && (
            <div class="ai-option-radio">
              <RadioGroup theme="button" aria-label={label} {...props} />
            </div>
          )}
          <div class={options.length <= 4 ? 'ai-option-select' : ''}>
            <Select aria-label={label} {...props} />
          </div>
        </div>
      );
    }
    function capabilities() {
      const { config } = draft.value;
      const levels = efforts(config);
      const optional = levels?.includes('off');
      const strengths = levels?.filter((v) => v !== 'off') ?? [];
      const output = config.output ?? 'auto';
      const observed = requests.value.observed(config);
      const thinking = config.effort && config.effort !== 'off' ? 'on' : (config.effort ?? 'auto');
      const modes = {
        auto: undefined,
        off: 'off',
        on: strengths.includes('medium') ? 'medium' : strengths[0],
      } as const;
      const hints = {
        auto: observed === false ? 'ai.fullHint' : 'ai.autoHint',
        stream: 'ai.streamHint',
        full: 'ai.fullHint',
      } as const;
      const strength = config.effort ?? 'auto';
      const options = optional ? strengths : ['auto' as const, ...strengths];
      return (
        <>
          <div class="settings-field">
            <div class="ai-settings-row">
              <span>{t('ai.output')}</span>
              <small>{outputLabel(observed)}</small>
            </div>
            {choices(
              t('ai.output'),
              output,
              (['auto', 'stream', 'full'] as const).map((value) => ({ value, label: t(`ai.output.${value}`) })),
              (v) => (config.output = v === 'auto' ? undefined : (v as OutputMode)),
            )}
            <small>{t(hints[output])}</small>
          </div>
          <div class="settings-field">
            <div class="ai-settings-row">
              <span>{t('ai.thinking')}</span>
              <small>{reasoningLabel(levels)}</small>
            </div>
            {optional &&
              choices(
                t('ai.thinking'),
                thinking,
                (['auto', 'off', 'on'] as const).map((value) => ({ value, label: t(`ai.effort.${value}`) })),
                (v) => (config.effort = modes[v as keyof typeof modes]),
              )}
            {strengths.length > 1 && (!optional || thinking === 'on') && (
              <div class="ai-choices settings-field">
                <div class="ai-settings-row">
                  <span>{t('ai.strength')}</span>
                </div>
                {choices(
                  t('ai.strength'),
                  strength,
                  options.map((value) => ({ value, label: t(`ai.effort.${value}`) })),
                  (v) => (config.effort = v === 'auto' ? undefined : (v as Effort)),
                )}
              </div>
            )}
            {optional && strengths.length === 1 && <small>{t('ai.thinkHigh')}</small>}
            {!!levels?.length && <small>{t(optional ? 'ai.fastInline' : 'ai.inlineLow')}</small>}
          </div>
        </>
      );
    }
    function testActions(showResult: boolean) {
      const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
      return (
        <div class="ai-test">
          <Tooltip content={t('ai.testCost')} placement="top-right">
            <Button variant="outline" disabled={!!issue.value} loading={testing.value} onClick={() => void test()}>
              {t('ai.test')}
            </Button>
          </Tooltip>
          {(success.value || error.value) && (
            <Popup
              trigger="click"
              placement="bottom-right"
              content={() => (
                <div class="ai-result-details">
                  <strong>{t('ai.testDetails')}</strong>
                  {error.value ? (
                    <>
                      <span role="alert">{error.value}</span>
                      <Button
                        size="small"
                        variant="outline"
                        onClick={() =>
                          void navigator.clipboard.writeText(error.value).catch(() => notifyWarning(t('ai.copyFail')))
                        }
                      >
                        {t('ai.copy')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <span>{t('ai.accepted')}</span>
                      <span>
                        {t('ai.output')} · {t(first.value !== undefined ? 'ai.streamOk' : 'ai.output.full')}
                      </span>
                      {first.value !== undefined && (
                        <span>
                          {t('ai.firstText')} · {seconds(first.value)}
                        </span>
                      )}
                    </>
                  )}
                  <span>
                    {t('ai.duration')} · {seconds(elapsed.value)}
                  </span>
                </div>
              )}
            >
              <Button
                size="small"
                variant="text"
                theme={error.value ? 'danger' : 'success'}
                aria-label={[t('ai.testDetails'), t(success.value ? 'ai.connected' : 'ai.failed')].join(' · ')}
              >
                {showResult && (
                  <span class="ai-test-caption" role="status">
                    {t(success.value ? 'ai.connected' : 'ai.failed')}
                  </span>
                )}
                <InfoCircleIcon />
              </Button>
            </Popup>
          )}
        </div>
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
    const active = computed(() => {
      const { config } = draft.value;
      const saved = ai.config.value;
      return (
        ai.modelEnabled.value &&
        settings.credential.change === 'keep' &&
        !settings.credential.input &&
        saved.protocol === config.protocol &&
        saved.endpoint === config.endpoint &&
        !!saved.exact === !!config.exact &&
        saved.model === config.model.trim() &&
        saved.effort === config.effort &&
        saved.output === config.output
      );
    });
    function modelStatus() {
      const { modelEnabled } = draft.value;
      if (settings.credential.change === 'delete') return t('ai.pendingOff');
      if (issue.value && !settings.credential.checking) return [t('ai.modelOff'), issue.value].join(' · ');
      if (!modelEnabled) {
        return t(ai.modelEnabled.value ? 'ai.pendingOff' : 'ai.modelOff');
      }
      return t(active.value ? 'ai.modelOn' : 'ai.pendingOn');
    }
    function model() {
      const { config } = draft.value;
      const status = modelStatus();
      const current = ai.config.value;
      const outcome = ai.requests.status(current);
      const enabled = ai.modelEnabled.value;
      const tagTheme = { success: 'success', error: 'danger', untested: 'warning' } as const;
      const tagLabel = { success: 'ai.current', error: 'ai.currentFailed', untested: 'ai.currentUntested' } as const;
      const state = outcome ?? 'untested';
      const protocols = Object.keys(services) as Protocol[];
      return (
        <div class="settings-form ai-settings ai-model-form">
          <div class="ai-settings-row ai-current">
            <span class="skill-icon">
              <AiIcon />
            </span>
            <div style={{ flex: 1 }}>
              <strong>{current.model || t('ai.modelOff')}</strong>{' '}
              {current.model && (
                <span role="status">
                  <Tag size="small" theme={enabled ? tagTheme[state] : 'default'} variant="light">
                    {t(enabled ? tagLabel[state] : 'ai.modelOff')}
                  </Tag>
                </span>
              )}
              <small>
                {protocolName(current.protocol)} · {t(`ai.output.${current.output ?? 'auto'}`)} · {t('ai.thinking')}{' '}
                {t(`ai.effort.${current.effort ?? 'auto'}`)}
              </small>
              <small>{t('ai.shared')}</small>
            </div>
            {testActions(!active.value)}
          </div>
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
                  changeModel(
                    draft.value,
                    v === ai.config.value.protocol ? { ...ai.config.value } : newConfig(v as Protocol),
                  );
                  draft.value.completion.enabled = false;
                }
              }}
            />
            <small>{t(`ai.${config.protocol}Hint`)}</small>
          </div>
          {config.protocol !== 'tokenhub' && (
            <label class="settings-field">
              {t(config.exact ? 'ai.fullUrl' : 'ai.endpoint')}
              <Input
                value={config.endpoint}

                placeholder={services[config.protocol].base}
                onChange={(v) => {
                  changeModel(draft.value, { ...config, endpoint: String(v) });
                  draft.value.modelEnabled = false;
                  config.hasKey = false;
                  draft.value.completion.enabled = false;
                }}
              />
            </label>
          )}
          <div class={['settings-field', { 'ai-key-row': config.hasKey && settings.credential.change === 'keep' }]}>
            {t('ai.key')}
            {credentialField()}
          </div>
          {modelFields()}
        </div>
      );
    }
    return model;
  },
});

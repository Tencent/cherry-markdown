import { useModelSettings } from './useModelSettings';
import { efforts, type Effort } from '@/services/ai/reasoning';
import { defineComponent } from 'vue';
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
import { services, type Protocol, type OutputMode } from '@/services/ai/protocol';
import { changeModel, modelIssue, newConfig } from '@/services/ai/settings';

export default defineComponent({
  setup() {
    const {
      ai,
      settings,
      draft,
      connection,
      catalog,
      vaultError,
      retryCredential,
      requests,
      testConnection,
      fetchModels,
      issue,
      available,
      active,
    } = useModelSettings();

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
            <Button variant="outline" size="small" onClick={retryCredential}>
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
              {!catalog.models.length ? (
                <Input aria-label={t('ai.modelName')} value={config.model} onChange={(v) => selectModel(String(v))} />
              ) : (
                <Select
                  aria-label={t('ai.modelName')}
                  filterable
                  creatable
                  value={config.model}
                  onCreate={(v) => selectModel(String(v))}
                  popupVisible={catalog.expanded}
                  onPopupVisibleChange={(v) => (catalog.expanded = v)}
                  onChange={(v) => {
                    selectModel(String(v));
                    catalog.expanded = false;
                  }}
                >
                  {catalog.models.map((value) => {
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
                loading={catalog.loading}
                disabled={blocked}
                onClick={() => void fetchModels()}
              >
                {t(catalog.models.length ? 'ai.refreshModels' : 'ai.fetchModels')}
              </Button>
            </div>
            {!catalogSupported && <small>{t('ai.listUnsupported')}</small>}{' '}
            {catalogSupported && required && !credential.checking && <small>{required}</small>}
            {catalog.error && <small role="alert">{t(catalog.error)}</small>}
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
            <Button
              variant="outline"
              disabled={!!issue.value}
              loading={connection.testing}
              onClick={() => void testConnection()}
            >
              {t('ai.test')}
            </Button>
          </Tooltip>
          {(connection.success || connection.error) && (
            <Popup
              trigger="click"
              placement="bottom-right"
              content={() => (
                <div class="ai-result-details">
                  <strong>{t('ai.testDetails')}</strong>
                  {connection.error ? (
                    <>
                      <span role="alert">{connection.error}</span>
                      <Button
                        size="small"
                        variant="outline"
                        onClick={() =>
                          void navigator.clipboard
                            .writeText(connection.error)
                            .catch(() => notifyWarning(t('ai.copyFail')))
                        }
                      >
                        {t('ai.copy')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <span>{t('ai.accepted')}</span>
                      <span>
                        {t('ai.output')} · {t(connection.firstTextMs !== undefined ? 'ai.streamOk' : 'ai.output.full')}
                      </span>
                      {connection.firstTextMs !== undefined && (
                        <span>
                          {t('ai.firstText')} · {seconds(connection.firstTextMs)}
                        </span>
                      )}
                    </>
                  )}
                  <span>
                    {t('ai.duration')} · {seconds(connection.elapsedMs)}
                  </span>
                </div>
              )}
            >
              <Button
                size="small"
                variant="text"
                theme={connection.error ? 'danger' : 'success'}
                aria-label={[t('ai.testDetails'), t(connection.success ? 'ai.connected' : 'ai.failed')].join(' · ')}
              >
                {showResult && (
                  <span class="ai-test-caption" role="status">
                    {t(connection.success ? 'ai.connected' : 'ai.failed')}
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

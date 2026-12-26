import { defineComponent, computed, ref, toRef, watch, onScopeDispose } from 'vue';
import { t } from '../../../i18n';
import { useSettingsDraft } from './draft';
import { Input } from 'tdesign-vue-next/es/input';
import { Button } from 'tdesign-vue-next/es/button';
import { Radio, RadioGroup } from 'tdesign-vue-next/es/radio';
import type { ImageBedProvider } from '../../../store';
import { testImageBedConnection } from '../../composables/useImageBedUploader';
const getProviderOptions = (): Array<{
  value: ImageBedProvider;
  label: string;
  hint: string;
}> => [
  {
    value: 'none',
    label: t('settings.inline'),
    hint: t('settings.inlineHint'),
  },
  {
    value: 'picgo',
    label: 'PicGo Server',
    hint: t('settings.picgoHint'),
  },
  {
    value: 'custom',
    label: t('settings.custom'),
    hint: t('settings.customHint'),
  },
];
type TestResult = {
  ok: boolean;
  message: string;
} | null;
export default defineComponent({
  name: 'HostingSettings',
  setup() {
    const settings = useSettingsDraft();
    const draft = toRef(settings, 'hosting');
    const pending = ref<AbortController | null>(null);
    const testing = computed(() => pending.value !== null);
    const testResult = ref<TestResult>(null);
    const canTest = computed(() => draft.value.provider === 'picgo' || draft.value.provider === 'custom');
    const invalidateTest = () => {
      pending.value?.abort();
      pending.value = null;
      testResult.value = null;
    };
    watch([draft, () => settings.display.locale], invalidateTest, { deep: true, flush: 'sync' });
    onScopeDispose(invalidateTest);

    const handleTest = async (): Promise<void> => {
      const { provider } = draft.value;
      if (provider === 'none' || testing.value) return;
      const request = new AbortController();
      pending.value = request;
      testResult.value = null;
      try {
        const result = await testImageBedConnection(provider, draft.value, request.signal);
        if (!request.signal.aborted) testResult.value = result;
      } finally {
        if (!request.signal.aborted) pending.value = null;
      }
    };
    const addHeader = (): void => {
      draft.value.custom.headers = [
        ...draft.value.custom.headers,
        {
          key: '',
          value: '',
        },
      ];
    };
    const removeHeader = (index: number): void => {
      draft.value.custom.headers = draft.value.custom.headers.filter((_, i) => i !== index);
    };
    const renderCustomFields = () => {
      const { custom } = draft.value;
      return (
        <div class="settings-form">
          <label class="settings-field">
            {t('settings.url')}
            <Input
              value={custom.url}
              placeholder="https://your-server.com/upload"
              onChange={(value) => {
                custom.url = String(value);
              }}
            />
          </label>
          <label class="settings-field">
            {t('settings.field')}
            <Input
              value={custom.fieldName}
              placeholder="file"
              onChange={(value) => {
                custom.fieldName = String(value);
              }}
            />
            <small>{t('settings.fieldHint')}</small>
          </label>
          <label class="settings-field">
            {t('settings.responsePath')}
            <Input
              value={custom.responseUrlPath}
              placeholder="data.url"
              onChange={(value) => {
                custom.responseUrlPath = String(value);
              }}
            />
            <small>{t('settings.responseHint')}</small>
          </label>
          <div class="settings-headers-header">
            {t('settings.headers')}
            <Button size="small" variant="outline" onClick={addHeader}>
              {t('settings.add')}
            </Button>
          </div>
          {custom.headers.map((header, index) => (
            <div class="settings-header-row" key={index}>
              <Input
                value={header.key}
                placeholder={t('settings.headerName')}
                onChange={(value) => {
                  custom.headers[index].key = String(value);
                }}
              />
              <Input
                value={header.value}
                placeholder={t('settings.headerValue')}
                onChange={(value) => {
                  custom.headers[index].value = String(value);
                }}
              />
              <Button theme="danger" variant="text" onClick={() => removeHeader(index)}>
                {t('settings.delete')}
              </Button>
            </div>
          ))}
        </div>
      );
    };
    return () => (
      <section class="settings-section">
        <h4>{t('settings.hosting')}</h4>
        <p>{t('settings.hostingHint')}</p>
        <RadioGroup
          class="settings-provider-list"
          name="image-bed-provider"
          value={draft.value.provider}
          onChange={(next) => {
            if (next === 'none' || next === 'picgo' || next === 'custom') {
              draft.value.provider = next;
            }
          }}
        >
          {getProviderOptions().map((opt) => (
            <Radio key={opt.value} value={opt.value}>
              <span class="settings-field">
                {opt.label}
                <small>{opt.hint}</small>
              </span>
            </Radio>
          ))}
        </RadioGroup>
        {draft.value.provider === 'picgo' && (
          <label class="settings-field">
            {t('settings.picgoUrl')}
            <Input
              value={draft.value.picgo.url}
              placeholder="http://127.0.0.1:36677/upload"
              onChange={(value) => {
                draft.value.picgo.url = String(value);
              }}
            />
            <small>{t('settings.picgoUrlHint')}</small>
          </label>
        )}
        {draft.value.provider === 'custom' && renderCustomFields()}
        {canTest.value && (
          <div class="settings-test-row">
            <Button variant="outline" loading={testing.value} onClick={() => void handleTest()}>
              {testing.value ? t('settings.testing') : t('settings.test')}
            </Button>
            {testResult.value && (
              <span class={['settings-test-result', testResult.value.ok ? 'ok' : 'err']}>
                {testResult.value.message}
              </span>
            )}
          </div>
        )}
      </section>
    );
  },
});

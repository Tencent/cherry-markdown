import { Input } from 'tdesign-vue-next/es/input';
import { InputNumber } from 'tdesign-vue-next/es/input-number';
import { Radio, RadioGroup } from 'tdesign-vue-next/es/radio';
import { Button } from 'tdesign-vue-next/es/button';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { defineComponent, ref, computed, watch } from 'vue';
import {
  useImageBedStore,
  usePreferencesStore,
  type ImageBedProvider,
  type ImageBedState,
  type UILocale,
} from '../../store';
import { LOCALE_OPTIONS, t } from '../../i18n';
import {
  CONTENT_FONT_SIZE_DEFAULT,
  CONTENT_FONT_SIZE_MAX,
  CONTENT_FONT_SIZE_MIN,
  FIXED_WIDTH_DEFAULT,
  FIXED_WIDTH_MAX,
  FIXED_WIDTH_MIN,
} from '../../store/modal/preferences';
import { testImageBedConnection } from '../composables/useImageBedUploader';
import './settings-dialog.css';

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
  name: 'SettingsDialog',
  props: {
    visible: {
      type: Boolean,
      required: true,
    },
  },
  emits: {
    close: () => true,
  },
  setup(props, { emit }) {
    const store = useImageBedStore();
    const preferences = usePreferencesStore();

    // Local draft: only committed to store on "保存"; discarded on "取消"
    const draft = ref<ImageBedState>(cloneState(store.$state));
    // 专注模式 - 固定宽度草稿（px）；同样只在“保存”时提交
    const fixedWidthDraft = ref<number>(preferences.fixedWidthValue);
    const contentFontSizeDraft = ref<number>(preferences.contentFontSize);
    const explorerShowHiddenItemsDraft = ref<boolean>(preferences.explorerShowHiddenItems);
    const localeDraft = ref<UILocale>(preferences.locale);
    let localeBeforeOpen: UILocale = preferences.locale;

    // 每次弹窗打开时，用最新的 store 状态刷新草稿
    watch(
      () => props.visible,
      (v) => {
        if (v) {
          draft.value = cloneState(store.$state);
          fixedWidthDraft.value = preferences.fixedWidthValue;
          contentFontSizeDraft.value = preferences.contentFontSize;
          explorerShowHiddenItemsDraft.value = preferences.explorerShowHiddenItems;
          localeDraft.value = preferences.locale;
          localeBeforeOpen = preferences.locale;
          testResult.value = null;
        }
      },
    );
    const testing = ref(false);
    const testResult = ref<TestResult>(null);
    const canTest = computed(() => draft.value.provider === 'picgo' || draft.value.provider === 'custom');
    const handleTest = async (): Promise<void> => {
      if (!canTest.value) return;
      testing.value = true;
      testResult.value = null;
      try {
        testResult.value = await testImageBedConnection(draft.value.provider as 'picgo' | 'custom', draft.value);
      } finally {
        testing.value = false;
      }
    };
    const handleSave = (): void => {
      store.replaceAll(cloneState(draft.value));
      // 固定宽度：写回前需限制到合法范围内，store 内部也会再做一次 clamp
      const raw = Number(fixedWidthDraft.value);
      const px = Number.isFinite(raw) ? raw : FIXED_WIDTH_DEFAULT;
      preferences.setFixedWidthValue(Math.min(FIXED_WIDTH_MAX, Math.max(FIXED_WIDTH_MIN, Math.round(px))));
      const rawFontSize = Number(contentFontSizeDraft.value);
      const fontSize = Number.isFinite(rawFontSize) ? rawFontSize : CONTENT_FONT_SIZE_DEFAULT;
      preferences.setContentFontSize(
        Math.min(CONTENT_FONT_SIZE_MAX, Math.max(CONTENT_FONT_SIZE_MIN, Math.round(fontSize))),
      );
      preferences.setExplorerShowHiddenItems(explorerShowHiddenItemsDraft.value);
      if (preferences.locale !== localeDraft.value) {
        preferences.setLocale(localeDraft.value);
      }
      emit('close');
    };
    const handleCancel = (): void => {
      if (preferences.locale !== localeBeforeOpen) {
        preferences.setLocale(localeBeforeOpen);
        localeDraft.value = localeBeforeOpen;
      }
      emit('close');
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
    const renderSize = (
      field: 'width' | 'size',

      min: number,
      max: number,
      initial: number,
    ) => (
      <section class="settings-section">
        <h4>{field === 'width' ? t('settings.focus') : t('settings.font')}</h4>
        <p>{field === 'width' ? t('settings.focusHint') : t('settings.fontHint')}</p>
        <label class="settings-field">
          {field === 'width' ? t('settings.width') : t('settings.size')}
          <InputNumber
            min={min}
            max={max}
            step={1}
            value={field === 'width' ? fixedWidthDraft.value : contentFontSizeDraft.value}
            placeholder={String(initial)}
            onChange={(next) => {
              if (field === 'width') fixedWidthDraft.value = Number(next);
              else contentFontSizeDraft.value = Number(next);
            }}
          />
          <small>
            {t(field === 'width' ? 'settings.widthHint' : 'settings.sizeHint', { min, max, default: initial })}
          </small>
        </label>
      </section>
    );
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
      <Dialog
        placement="center"
        visible={props.visible}
        destroyOnClose
        width="min(560px, 94vw)"
        header={t('common.settings')}
        closeBtn={false}
        onClose={handleCancel}
        confirmBtn={t('settings.save')}
        cancelBtn={t('common.cancel')}
        onConfirm={handleSave}
      >
        <div class="settings-dialog">
          <section class="settings-section">
            <h4>{t('settings.language')}</h4>
            <p>{t('settings.languageHint')}</p>
            <RadioGroup
              value={localeDraft.value}
              name="ui-locale"
              options={LOCALE_OPTIONS}
              onChange={(next) => {
                const locale = LOCALE_OPTIONS.find((opt) => opt.value === next)?.value;
                if (locale) {
                  localeDraft.value = locale;
                  preferences.setLocale(locale);
                }
              }}
            />
          </section>
          {renderSize('width', FIXED_WIDTH_MIN, FIXED_WIDTH_MAX, FIXED_WIDTH_DEFAULT)}
          {renderSize('size', CONTENT_FONT_SIZE_MIN, CONTENT_FONT_SIZE_MAX, CONTENT_FONT_SIZE_DEFAULT)}
          <section class="settings-section">
            <h4>{t('sidebar.explorer')}</h4>
            <p>{t('settings.explorerHint')}</p>
            <div class="settings-field">
              {t('settings.showHidden')}
              <RadioGroup
                value={explorerShowHiddenItemsDraft.value}
                onChange={(next) => {
                  explorerShowHiddenItemsDraft.value = next === true;
                }}
              >
                <Radio value={true}>{t('settings.yes')}</Radio>
                <Radio value={false}>{t('settings.no')}</Radio>
              </RadioGroup>
            </div>
          </section>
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
                  testResult.value = null;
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
        </div>
      </Dialog>
    );
  },
});
function cloneState(state: ImageBedState): ImageBedState {
  return {
    provider: state.provider,
    picgo: {
      ...state.picgo,
    },
    custom: {
      url: state.custom.url,
      fieldName: state.custom.fieldName,
      responseUrlPath: state.custom.responseUrlPath,
      headers: state.custom.headers.map((h) => ({
        ...h,
      })),
    },
  };
}

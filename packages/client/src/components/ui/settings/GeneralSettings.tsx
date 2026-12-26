import { defineComponent } from 'vue';
import { useSettingsDraft } from './draft';
import { LOCALE_OPTIONS, setUILocale, t } from '../../../i18n';
import { Switch } from 'tdesign-vue-next/es/switch';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
export default defineComponent({
  name: 'GeneralSettings',
  setup() {
    const draft = useSettingsDraft();
    return () => (
      <>
        <section class="settings-section">
          <h4>{t('settings.language')}</h4>
          <p>{t('settings.languageHint')}</p>
          <RadioGroup
            value={draft.locale}
            theme="button"
            variant="default-filled"
            name="ui-locale"
            options={LOCALE_OPTIONS}
            onChange={(next) => {
              const locale = LOCALE_OPTIONS.find((opt) => opt.value === next)?.value;
              if (locale) {
                draft.locale = locale;
                setUILocale(locale);
              }
            }}
          />
        </section>
        <section class="settings-section">
          <h4>{t('sidebar.explorer')}</h4>
          <label class="settings-toggle">
            {t('settings.showHidden')}
            <Switch
              aria-label={t('settings.showHidden')}
              value={draft.showHidden}
              onChange={(value) => {
                draft.showHidden = value === true;
              }}
            />
          </label>
        </section>
      </>
    );
  },
});

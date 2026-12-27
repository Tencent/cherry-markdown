import { defineComponent } from 'vue';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { t } from '../../i18n';
import {
  CONTENT_FONT_SIZE_MIN,
  CONTENT_FONT_SIZE_MAX,
  CONTENT_FONT_SIZE_DEFAULT,
  FIXED_WIDTH_MIN,
  FIXED_WIDTH_MAX,
  FIXED_WIDTH_DEFAULT,
} from '../../store/preferences';
import SettingsNumberField from './SettingsNumberField';
import { useSettingsDraft } from './useSettingsSession';

export default defineComponent({
  name: 'EditorSettings',
  setup() {
    const draft = useSettingsDraft();
    return () => (
      <>
        <section class="settings-section">
          <h4>{t('settings.font')}</h4>
          <p>{t('settings.fontHint')}</p>
          <SettingsNumberField
            label={t('settings.size')}
            min={CONTENT_FONT_SIZE_MIN}
            max={CONTENT_FONT_SIZE_MAX}
            initial={CONTENT_FONT_SIZE_DEFAULT}
            value={draft.display.contentFontSize}
            onChange={(value) => {
              draft.display.contentFontSize = value;
            }}
          />
        </section>
        <section class="settings-section">
          <h4>{t('settings.focus')}</h4>
          <p>{t('settings.focusHint')}</p>
          <div class="settings-field">
            <RadioGroup
              aria-label={t('settings.layout')}
              theme="button"
              variant="default-filled"
              name="focus-width"
              value={draft.display.widthMode}
              options={[
                { value: 'fixed', label: t('status.fixed') },
                { value: 'auto', label: t('status.full') },
              ]}
              onChange={(value) => {
                if (value === 'fixed' || value === 'auto') draft.display.widthMode = value;
              }}
            />
          </div>
          <SettingsNumberField
            class="settings-width"
            label={t('settings.width')}
            min={FIXED_WIDTH_MIN}
            max={FIXED_WIDTH_MAX}
            initial={FIXED_WIDTH_DEFAULT}
            disabled={draft.display.widthMode === 'auto'}
            value={draft.display.fixedWidthValue}
            onChange={(value) => {
              draft.display.fixedWidthValue = value;
            }}
          />
        </section>
      </>
    );
  },
});

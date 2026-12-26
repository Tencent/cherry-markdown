import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { InputNumber } from 'tdesign-vue-next/es/input-number';
import { defineComponent } from 'vue';
import { t } from '../../../i18n';
import {
  FIXED_WIDTH_MIN as min,
  FIXED_WIDTH_MAX as max,
  FIXED_WIDTH_DEFAULT as initial,
} from '../../../store/modal/preferences';
import FontSettings from './FontSettings';
import { useSettingsDraft } from './draft';
export default defineComponent({
  name: 'EditorSettings',
  setup() {
    const draft = useSettingsDraft();
    return () => (
      <>
        <FontSettings />
        <section class="settings-section">
          <h4>{t('settings.focus')}</h4>
          <p>{t('settings.focusHint')}</p>
          <div class="settings-field">
            <RadioGroup
              aria-label={t('settings.layout')}
              theme="button"
              variant="default-filled"
              name="focus-width"
              value={draft.widthMode}
              options={[
                { value: 'fixed', label: t('status.fixed') },
                { value: 'auto', label: t('status.full') },
              ]}
              onChange={(value) => {
                if (value === 'fixed' || value === 'auto') draft.widthMode = value;
              }}
            />
          </div>
          <label class="settings-field settings-size settings-width">
            {t('settings.width')}
            <InputNumber
              min={min}
              max={max}
              disabled={draft.widthMode === 'auto'}
              value={draft.width}
              placeholder={String(initial)}
              onChange={(value) => {
                draft.width = Number(value);
              }}
            />
            <small>{t('settings.rangeHint', { min, max, default: initial })}</small>
          </label>
        </section>
      </>
    );
  },
});

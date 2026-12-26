import { InputNumber } from 'tdesign-vue-next/es/input-number';
import { defineComponent } from 'vue';
import { t } from '../../../i18n';
import {
  CONTENT_FONT_SIZE_MIN as min,
  CONTENT_FONT_SIZE_MAX as max,
  CONTENT_FONT_SIZE_DEFAULT as initial,
} from '../../../store/modal/preferences';
import { useSettingsDraft } from './draft';

export default defineComponent({
  name: 'FontSettings',
  setup() {
    const draft = useSettingsDraft();
    return () => (
      <section class="settings-section">
        <h4>{t('settings.font')}</h4>
        <p>{t('settings.fontHint')}</p>
        <label class="settings-field settings-size">
          {t('settings.size')}
          <InputNumber
            min={min}
            max={max}
            value={draft.size}
            placeholder={String(initial)}
            onChange={(value) => {
              draft.size = Number(value);
            }}
          />
          <small>{t('settings.rangeHint', { min, max, default: initial })}</small>
        </label>
      </section>
    );
  },
});

import { defineComponent } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Popup } from 'tdesign-vue-next/es/popup';
import { ChevronDownIcon } from 'tdesign-icons-vue-next';
import { usePreferencesStore } from '../../store';
import { FOCUS_WIDTHS } from '../../store/modal/preferences';
import { t } from '../../i18n';
import { useEditorPanels } from '../composables/useEditorPanels';

export default defineComponent({
  name: 'FocusWidth',
  emits: { customize: () => true },
  setup(_, { emit }) {
    const prefs = usePreferencesStore();
    const { panel, popup } = useEditorPanels();
    return () => {
      const width = prefs.display.widthMode === 'auto' ? 'auto' : prefs.display.fixedWidthValue;
      const options = [
        ...FOCUS_WIDTHS.map((value, i) => ({
          value,
          label: [t('status.compact'), t('status.standard'), t('status.wide')][i],
        })),
        { value: 'auto' as const, label: t('status.full') },
      ];
      const selected = options.find((item) => item.value === width);
      return (
        <Popup
          {...popup('width')}
          placement="top"
          content={() => (
            <div class="editor-menu">
              {options.map(({ value, label }) => (
                <Button
                  key={value}
                  variant="text"
                  aria-pressed={value === width}
                  onClick={() => {
                    prefs.setFocusWidth(value);
                    panel.value = null;
                  }}
                >
                  {label} · {value === 'auto' ? '90%' : `${value} px`}
                </Button>
              ))}
              <Button
                variant="text"
                aria-pressed={!selected}
                onClick={() => {
                  panel.value = null;
                  emit('customize');
                }}
              >
                {t('status.customWidth')}
              </Button>
            </div>
          )}
        >
          <Button variant="text" class="status-action" size="small">
            {selected?.label ?? `${width} px`}
            <ChevronDownIcon size="14px" />
          </Button>
        </Popup>
      );
    };
  },
});

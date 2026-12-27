import { ChevronDownIcon, CodeIcon, ViewColumnIcon, BrowseIcon, Edit1Icon } from 'tdesign-icons-vue-next';
import { defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Popup } from 'tdesign-vue-next/es/popup';
import { useEditorPanels } from '../../composables/useEditorPanels';
import { RadioButton, RadioGroup } from 'tdesign-vue-next/es/radio';
import { t } from '../../i18n';
import type { ViewMode } from '../../composables/useViewMode';
import type { ClientEditor } from '../../composables/useEditorAdapter';

const getViewModeOptions = (): Array<{
  value: ViewMode;
  icon: typeof CodeIcon;
  label: string;
  title: string;
}> => [
  {
    value: 'editOnly',
    icon: CodeIcon,
    label: t('status.source'),
    title: t('status.sourceHint'),
  },
  {
    value: 'edit&preview',
    icon: ViewColumnIcon,
    label: t('status.split'),
    title: t('status.splitHint'),
  },
  {
    value: 'previewOnly',
    icon: BrowseIcon,
    label: t('status.preview'),
    title: t('status.previewHint'),
  },
  {
    value: 'wysiwyg',
    icon: Edit1Icon,
    label: t('status.wysiwyg'),
    title: t('status.wysiwygHint'),
  },
];

export default defineComponent({
  name: 'ViewControls',
  props: { editor: { type: Object as PropType<ClientEditor>, required: true } },
  setup(props) {
    const { activeViewMode, applyViewMode, focusMode } = props.editor;
    const { panel, popup } = useEditorPanels();
    return () => {
      const options = getViewModeOptions();
      if (focusMode.value) {
        const active = options.find((option) => option.value === activeViewMode.value);
        return (
          <Popup
            {...popup('view')}
            placement="top"
            content={() => (
              <div class="editor-menu">
                {options.map(({ value, label, icon: Icon }) => (
                  <Button
                    key={value}
                    variant="text"
                    aria-pressed={value === activeViewMode.value}
                    onClick={() => {
                      panel.value = null;
                      applyViewMode(value);
                    }}
                  >
                    <Icon size="15px" />
                    {label}
                  </Button>
                ))}
              </div>
            )}
          >
            <Button variant="text" size="small" class="status-action" aria-label={t('status.viewMode')}>
              {active?.label}
              <ChevronDownIcon size="14px" />
            </Button>
          </Popup>
        );
      }
      return (
        <RadioGroup
          class="status-view-segment"
          name="editor-view"
          size="small"
          theme="button"
          variant="default-filled"
          aria-label={t('status.viewMode')}
          value={activeViewMode.value}
          onChange={(value) => {
            const option = options.find((item) => item.value === value);
            if (option) applyViewMode(option.value);
          }}
        >
          {options.map(({ value, label, title, icon: Icon }) => (
            <RadioButton key={value} value={value} {...{ title, 'aria-label': label }}>
              <Icon class="view-icon" size="15px" />
              <span class="view-label">{label}</span>
            </RadioButton>
          ))}
        </RadioGroup>
      );
    };
  },
});

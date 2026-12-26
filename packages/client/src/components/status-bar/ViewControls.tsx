import { CodeIcon, ViewColumnIcon, BrowseIcon, Edit1Icon } from 'tdesign-icons-vue-next';
import { defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import { t } from '../../i18n';
import { AutoWidthIcon, FixedWidthIcon, FocusIcon } from '../icons';
import { useViewMode, type ViewMode } from '../composables/useViewMode';
import type { ClientEditor } from '../composables/useEditorAdapter';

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
    label: 'WYSIWYG',
    title: t('status.wysiwygHint'),
  },
];

export default defineComponent({
  name: 'ViewControls',
  props: { editor: { type: Object as PropType<ClientEditor>, required: true } },
  setup(props) {
    const { focusMode, widthMode, activeViewMode, applyViewMode, toggleFocusMode, toggleWidthMode } = useViewMode(
      props.editor,
    );
    return () => (
      <div class="status-center">
        <Tooltip placement="top" content={focusMode.value ? t('status.focusOn') : t('status.focus')}>
          <Button
            variant="text"
            size="small"
            type="button"
            class={[
              'status-action',
              'status-action-primary',
              {
                active: focusMode.value,
              },
            ]}
            aria-label={focusMode.value ? t('status.focusOn') : t('status.focus')}
            aria-pressed={focusMode.value}
            onClick={toggleFocusMode}
          >
            <FocusIcon />
            <span class="status-action-label">{focusMode.value ? t('status.focusOn') : t('status.focus')}</span>
          </Button>
        </Tooltip>
        {focusMode.value ? (
          <Tooltip placement="top" content={widthMode.value === 'fixed' ? t('status.fixedHint') : t('status.fullHint')}>
            <Button
              variant="text"
              size="small"
              type="button"
              class={['status-action', 'status-action-width']}
              aria-label={widthMode.value === 'fixed' ? t('status.fixed') : t('status.full')}
              onClick={toggleWidthMode}
            >
              {widthMode.value === 'fixed' ? <FixedWidthIcon /> : <AutoWidthIcon />}
              <span class="status-action-label">
                {widthMode.value === 'fixed' ? t('status.fixed') : t('status.full')}
              </span>
            </Button>
          </Tooltip>
        ) : null}
        <div class="status-view-segment" role="group" aria-label={t('status.viewMode')}>
          {getViewModeOptions().map((opt) => (
            <Tooltip placement="top" content={opt.title} key={opt.value}>
              <Button
                variant="text"
                size="small"
                type="button"
                class={[
                  'status-view-segment-item',
                  {
                    active: activeViewMode.value === opt.value,
                  },
                ]}
                aria-label={opt.label}
                aria-pressed={activeViewMode.value === opt.value}
                onClick={() => applyViewMode(opt.value)}
              >
                <opt.icon class="view-icon" size="16px" />
                <span class="view-label">{opt.label}</span>
              </Button>
            </Tooltip>
          ))}
        </div>
      </div>
    );
  },
});

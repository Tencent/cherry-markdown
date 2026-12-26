import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import { Button } from 'tdesign-vue-next/es/button';
import { defineComponent, type PropType } from 'vue';
import { ArrowIcon, SettingsIcon } from '../icons';
import type { ActivityPanelDefinition } from './types';
import { t } from '../../i18n';

// Left-side activity bar: top panel switcher + bottom collapse/settings/version.
export default defineComponent({
  name: 'ActivityBar',
  props: {
    panels: {
      type: Array as PropType<ActivityPanelDefinition[]>,
      required: true,
    },
    activePanelId: {
      type: String,
      required: true,
    },
    isCollapsed: {
      type: Boolean,
      required: true,
    },
    version: {
      type: String,
      required: true,
    },
  },
  emits: {
    selectPanel: (_panelId: string) => true,
    toggleCollapse: () => true,
    openSettings: () => true,
  },
  setup(props, { emit }) {
    return () => (
      <nav class="activity-bar" aria-label={t('sidebar.label')}>
        <div class="activity-buttons">
          {props.panels.map((panel) => (
            <Tooltip placement="right" content={panel.label} key={panel.id}>
              <Button
                variant="text"
                size="small"
                class={[
                  'activity-btn',
                  {
                    active: panel.id === props.activePanelId,
                  },
                ]}
                aria-label={panel.label}
                onClick={() => emit('selectPanel', panel.id)}
              >
                <panel.icon size={18} />
              </Button>
            </Tooltip>
          ))}
        </div>
        <div class="activity-footer">
          <Tooltip placement="right" content={props.isCollapsed ? t('sidebar.expand') : t('sidebar.collapse')}>
            <Button
              variant="text"
              size="small"
              class="activity-btn compact"
              aria-label={props.isCollapsed ? t('sidebar.expand') : t('sidebar.collapse')}
              onClick={() => emit('toggleCollapse')}
            >
              <ArrowIcon size={14} direction={props.isCollapsed ? 'right' : 'left'} />
            </Button>
          </Tooltip>
          <Tooltip placement="right" content={t('common.settings')}>
            <Button
              variant="text"
              size="small"
              class="activity-btn compact"
              aria-label={t('common.settings')}
              onClick={() => emit('openSettings')}
            >
              <SettingsIcon size={16} />
            </Button>
          </Tooltip>
          <span class="version-text" title={t('sidebar.version')}>{`v${props.version}`}</span>
        </div>
      </nav>
    );
  },
});

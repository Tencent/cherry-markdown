import { defineComponent, type PropType } from 'vue';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import { Button } from 'tdesign-vue-next/es/button';
import { SettingIcon, MenuFoldIcon, MenuUnfoldIcon } from 'tdesign-icons-vue-next';
import { t } from '../../i18n';
import type { ActivityPanelDefinition } from './types';

// Left-side activity bar: collapse control and panels at the top, settings and version at the bottom.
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
          <Tooltip placement="right" content={props.isCollapsed ? t('sidebar.expand') : t('sidebar.collapse')}>
            <Button
              variant="text"
              size="small"
              class="activity-btn sidebar-toggle"
              aria-expanded={!props.isCollapsed}
              aria-label={props.isCollapsed ? t('sidebar.expand') : t('sidebar.collapse')}
              onClick={() => emit('toggleCollapse')}
            >
              {props.isCollapsed ? <MenuUnfoldIcon size="20px" /> : <MenuFoldIcon size="20px" />}
            </Button>
          </Tooltip>
          {props.panels.map((panel) => (
            <Tooltip placement="right" content={panel.label} key={panel.id}>
              <Button
                variant="text"
                size="small"
                class={[
                  'activity-btn',
                  {
                    active: !props.isCollapsed && panel.id === props.activePanelId,
                  },
                ]}
                aria-label={panel.label}
                aria-pressed={!props.isCollapsed && panel.id === props.activePanelId}
                onClick={() => emit('selectPanel', panel.id)}
              >
                <panel.icon size={18} />
              </Button>
            </Tooltip>
          ))}
        </div>
        <div class="activity-footer">
          <Tooltip placement="right" content={t('common.settings')}>
            <Button
              variant="text"
              size="small"
              class="activity-btn compact"
              aria-label={t('common.settings')}
              onClick={() => emit('openSettings')}
            >
              <SettingIcon size="21px" />
            </Button>
          </Tooltip>
          <span class="version-text" title={t('sidebar.version')}>{`v${props.version}`}</span>
        </div>
      </nav>
    );
  },
});

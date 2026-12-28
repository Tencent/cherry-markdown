import { defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import type { PanelHeaderAction } from './types';

export default defineComponent({
  name: 'PanelHeader',
  props: {
    title: {
      type: String,
      required: true,
    },
    actions: {
      type: Array as PropType<PanelHeaderAction[]>,
      required: true,
    },
  },
  setup(props) {
    return () => (
      <header class="panel-header">
        <div class="panel-title">
          <h3>{props.title}</h3>
        </div>
        <div class="header-actions">
          {props.actions.map((action) => (
            <Tooltip
              key={action.id}
              content={action.disabled && action.disabledReason ? action.disabledReason : action.label}
              placement="bottom"
            >
              <span class="header-action-wrapper">
                <Button
                  variant="text"
                  size="small"
                  class="header-action"
                  aria-label={action.label}
                  disabled={action.disabled}
                  onClick={action.run}
                >
                  <action.icon size={16} />
                </Button>
              </span>
            </Tooltip>
          ))}
        </div>
      </header>
    );
  },
});

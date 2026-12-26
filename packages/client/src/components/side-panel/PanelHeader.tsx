import { Button } from 'tdesign-vue-next/es/button';
import { defineComponent, type PropType } from 'vue';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import type { PanelHeaderAction } from './types';

export default defineComponent({
  name: 'PanelHeader',
  props: {
    title: {
      type: String,
      required: true,
    },
    subtitle: {
      type: String,
      default: '',
    },
    actions: {
      type: Array as PropType<PanelHeaderAction[]>,
      required: true,
    },
  },
  emits: {
    action: (_actionId: string) => true,
  },
  setup(props, { emit }) {
    return () => (
      <header class="panel-header">
        <div class="panel-title">
          <h3>{props.title}</h3>
          {props.subtitle ? <p title={props.subtitle}>{props.subtitle}</p> : null}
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
                  onClick={() => emit('action', action.id)}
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

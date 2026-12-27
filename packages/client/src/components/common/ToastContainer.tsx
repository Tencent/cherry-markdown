import { defineComponent, Teleport, TransitionGroup } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { toasts, dismissNotify } from '../../utils/notifications';
import { t } from '../../i18n';
import './toast.css';

export default defineComponent({
  name: 'ToastContainer',
  setup() {
    return () => (
      <Teleport to="body">
        <div class="toast-container">
          <TransitionGroup name="toast">
            {toasts.value.map((toast) => (
              <div
                key={toast.id}
                class={['toast-item', `toast-${toast.type}`, { 'toast-dismissible': !toast.action }]}
                onClick={toast.action ? undefined : () => dismissNotify(toast.id)}
              >
                <span class="toast-message">{toast.message}</span>
                {toast.action ? (
                  <Button
                    variant="text"
                    size="small"
                    class="toast-action"
                    onClick={(event: MouseEvent) => {
                      event.stopPropagation();
                      const keepOpen = toast.action?.onClick();
                      // onClick 返回 false 表示保留 toast，否则关闭
                      if (keepOpen !== false) dismissNotify(toast.id);
                    }}
                  >
                    {toast.action.label}
                  </Button>
                ) : null}
                <Button
                  variant="text"
                  size="small"
                  class="toast-close"
                  aria-label={t('common.close')}
                  onClick={(event: MouseEvent) => {
                    event.stopPropagation();
                    dismissNotify(toast.id);
                  }}
                >
                  {'×'}
                </Button>
              </div>
            ))}
          </TransitionGroup>
        </div>
      </Teleport>
    );
  },
});

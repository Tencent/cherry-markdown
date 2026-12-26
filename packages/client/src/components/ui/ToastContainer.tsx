import { Button } from 'tdesign-vue-next/es/button';
import { defineComponent, Teleport, TransitionGroup } from 'vue';
import { useToast, type ToastItem } from '../composables/useToast';
import { t } from '../../i18n';
import './ui.css';

const getTypeClass = (type: ToastItem['type']): string => `toast-${type}`;
export default defineComponent({
  name: 'ToastContainer',
  setup() {
    const { toasts, removeToast } = useToast();
    return () => (
      <Teleport to="body">
        <div class="toast-container">
          <TransitionGroup name="toast">
            {toasts.value.map((toast) => (
              <div
                key={toast.id}
                class={['toast-item', getTypeClass(toast.type), { 'toast-dismissible': !toast.action }]}
                onClick={toast.action ? undefined : () => removeToast(toast.id)}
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
                      if (keepOpen !== false) removeToast(toast.id);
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
                    removeToast(toast.id);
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

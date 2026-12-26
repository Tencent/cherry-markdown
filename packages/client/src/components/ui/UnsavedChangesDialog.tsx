import { Button } from 'tdesign-vue-next/es/button';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { defineComponent } from 'vue';
import { t } from '../../i18n';
import './ui.css';

export type UnsavedDialogResult = 'save' | 'discard' | 'cancel';

export default defineComponent({
  name: 'UnsavedChangesDialog',
  props: {
    visible: {
      type: Boolean,
      required: true,
    },
  },
  emits: {
    close: (_result: UnsavedDialogResult) => true,
  },
  setup(props, { emit }) {
    const handleAction = (result: UnsavedDialogResult): void => emit('close', result);

    return () => (
      <Dialog
        placement="center"
        destroyOnClose
        visible={props.visible}
        header={t('unsaved.title')}
        closeBtn={false}
        onClose={() => handleAction('cancel')}
        footer={() => (
          <div class="dialog-actions">
            <Button theme="primary" onClick={() => handleAction('save')}>
              {t('unsaved.save')}
            </Button>
            <Button theme="danger" onClick={() => handleAction('discard')}>
              {t('unsaved.discard')}
            </Button>
            <Button variant="outline" onClick={() => handleAction('cancel')}>
              {t('common.cancel')}
            </Button>
          </div>
        )}
      >
        {t('unsaved.message')}
      </Dialog>
    );
  },
});

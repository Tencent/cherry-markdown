import { defineComponent } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { useUpdater } from '@/composables/useUpdater';
import { t } from '@/i18n';

export default defineComponent({
  name: 'UpdateDialog',
  setup() {
    const update = useUpdater();
    return () =>
      update?.offer && (
        <Dialog
          visible={update.visible}
          header={t('update.title')}
          placement="center"
          width="min(480px, 94vw)"
          footer={false}
          closeBtn={!update.busy || update.downloading}
          closeOnOverlayClick={false}
          closeOnEscKeydown={!update.busy || update.downloading}
          onClose={() => (update.downloading ? update.cancel() : update.dismiss())}
        >
          <h3>
            Cherry Markdown {update.current} → {update.offer.version}
          </h3>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '35vh', overflow: 'auto' }}>
            {update.offer.notes}
          </p>
          {update.error && <p role="alert">{update.error}</p>}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '20px' }}>
            <Button variant="text" disabled={update.busy} onClick={() => update.dismiss(true)}>
              {t('update.skip')}
            </Button>
            <Button
              variant="outline"
              style={{ marginLeft: 'auto' }}
              disabled={update.busy && !update.downloading}
              onClick={() => (update.downloading ? update.cancel() : update.dismiss())}
            >
              {update.downloading ? t('update.cancel') : t('update.later')}
            </Button>
            <Button theme="primary" loading={update.busy} onClick={() => void update.install()}>
              {update.progress ||
                (update.mode === 'manual' && t('update.release')) ||
                (update.dirty ? t('update.save') : t('update.install'))}
            </Button>
          </div>
        </Dialog>
      );
  },
});

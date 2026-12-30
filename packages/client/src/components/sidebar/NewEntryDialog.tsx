import { defineComponent, ref, type PropType } from 'vue';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Input } from 'tdesign-vue-next/es/input';
import { t } from '@/i18n';
import type { EntryType } from '@/types/directory';
import { createEntry } from '@/services/fileSystem';
import { errorMessage } from '@/utils/errorMessage';

export default defineComponent({
  name: 'NewEntryDialog',
  props: { type: { type: String as PropType<EntryType>, required: true }, parent: { type: String, required: true } },
  emits: { created: (_path: string) => true, cancel: () => true },
  setup(props, { emit }) {
    const name = ref('');
    const error = ref('');
    const busy = ref(false);
    async function submit() {
      if (busy.value || !name.value.trim()) return;
      busy.value = true;
      try {
        emit('created', await createEntry(props.parent, name.value, props.type));
      } catch (reason) {
        error.value = errorMessage(reason);
      } finally {
        busy.value = false;
      }
    }
    return () => (
      <Dialog
        visible
        placement="center"
        width="min(420px,94vw)"
        header={t(props.type === 'file' ? 'sidebar.newFile' : 'sidebar.newFolder')}
        confirmBtn={{ content: t('sidebar.createEntry'), disabled: !name.value.trim(), loading: busy.value }}
        cancelBtn={t('common.cancel')}
        onConfirm={submit}
        onClose={() => !busy.value && emit('cancel')}
      >
        <p class="entry-parent" title={props.parent}>
          {props.parent}
        </p>
        <Input
          autofocus
          placeholder={t(props.type === 'file' ? 'sidebar.fileName' : 'sidebar.folderName')}
          aria-label={t(props.type === 'file' ? 'sidebar.fileName' : 'sidebar.folderName')}
          value={name.value}
          disabled={busy.value}
          status={error.value ? 'error' : 'default'}
          tips={error.value}
          onChange={(value) => {
            name.value = String(value);
            error.value = '';
          }}
          onEnter={(_, { e }) => {
            if (!e.isComposing) void submit();
          }}
        />
      </Dialog>
    );
  },
});

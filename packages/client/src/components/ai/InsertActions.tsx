import { useAi } from '@/composables/useAi';
import { computed, defineComponent, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Dropdown } from 'tdesign-vue-next/es/dropdown';
import { ChevronDownIcon } from 'tdesign-icons-vue-next';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import type { WriteTarget } from '@/adapters/editorTypes';
import { t } from '@/i18n';
import { notifyError } from '@/utils/notifications';

export default defineComponent({
  props: {
    editor: { type: Object as PropType<ClientEditor>, required: true },
    text: { type: String, required: true },
    selected: Boolean,
  },
  emits: { inserted: (_before: string) => true },
  setup(props, { emit }) {
    const { editor } = props;
    const { invalidateCompletion } = useAi();
    const confirm = ref<string>();
    const preview = computed(() => editor.activeViewMode.value === 'previewOnly');
    const empty = computed(() => !editor.content.value.trim());
    const inserting = ref(false);
    const positioned = ref(false);
    function sync() {
      if (editor.switching.value || preview.value) return;
      const inEditor = document.activeElement?.closest('#markdown-editor,#milkdown-editor');
      if (inEditor) positioned.value = true;
      editor.markInsertion(!inEditor && positioned.value && !empty.value);
    }
    function focusChange() {
      if (!editor.switching.value && !preview.value) sync();
    }
    onMounted(() => {
      positioned.value = !!editor.captureRange() && (props.selected || !!editor.content.value);
      sync();
      document.addEventListener('focusin', focusChange);
    });
    onBeforeUnmount(() => {
      document.removeEventListener('focusin', focusChange);
      if (!editor.switching.value) editor.markInsertion(false);
    });
    watch([editor.documentVersion, editor.activeViewMode], () => {
      confirm.value = undefined;
      positioned.value = false;
      if (!editor.switching.value) editor.markInsertion(false);
    });
    watch(
      () => props.text,
      () => (confirm.value = undefined),
    );
    function apply(target: WriteTarget, expected?: string) {
      if (inserting.value || editor.switching.value) return;
      const version = editor.documentVersion.value;
      const { text } = props;
      inserting.value = true;
      if (preview.value) editor.applyViewMode('editOnly');
      void editor
        .run(async () => {
          const before = editor.getMarkdown();
          if (
            version !== editor.documentVersion.value ||
            text !== props.text ||
            preview.value ||
            (expected !== undefined && before !== expected)
          ) {
            notifyError(t('file.changed'));
            return;
          }
          const range = editor.captureRange();
          if (!range || (target === 'selection' && !range.selection)) {
            notifyError(t('ai.selectedHint'));
            return;
          }
          editor.markInsertion(false);
          invalidateCompletion();
          range.apply(target, text);
          editor.getMarkdown();
          editor.focus();
          emit('inserted', before);
        })
        .catch(() => notifyError(t('ai.incomplete')))
        .finally(() => (inserting.value = false));
    }
    return () => {
      const options = [
        { content: t('ai.end'), value: 'end' },
        { content: t('ai.start'), value: 'start' },
      ];
      if (props.selected) options.push({ content: t('ai.replace'), value: 'selection' });
      options.push({ content: t('ai.replaceAll'), value: 'document' });
      let label = t(props.selected ? 'ai.after' : 'ai.insert');
      if (!positioned.value) label = t('ai.end');
      if (empty.value) label = t('ai.writeBody');
      if (preview.value) label = t('ai.fromPreview');
      return (
        <div class="ai-insert">
          <Button
            block
            theme="primary"
            disabled={editor.switching.value || inserting.value}
            onClick={() => apply(!positioned.value && !empty.value ? 'end' : 'insert')}
          >
            {label}
          </Button>
          {!empty.value && !preview.value && (
            <Dropdown
              trigger="click"
              placement="top-right"
              options={options}
              onClick={(item) => {
                if (item.value === 'document') confirm.value = editor.getMarkdown();
                else apply(item.value as WriteTarget);
              }}
            >
              <Button
                shape="square"
                disabled={editor.switching.value || inserting.value}
                theme="primary"
                aria-label={t('ai.insertOptions')}
              >
                <ChevronDownIcon />
              </Button>
            </Dropdown>
          )}
          <Dialog
            placement="center"
            width="min(410px,94vw)"
            visible={confirm.value !== undefined}
            header={t('ai.replaceAll')}
            confirmBtn={{ theme: 'danger', content: t('ai.replaceAll') }}
            cancelBtn={t('common.cancel')}
            onClose={() => (confirm.value = undefined)}
            onConfirm={() => {
              if (confirm.value !== undefined) apply('document', confirm.value);
              confirm.value = undefined;
            }}
          >
            {t('ai.replaceConfirm')}
          </Dialog>
        </div>
      );
    };
  },
});

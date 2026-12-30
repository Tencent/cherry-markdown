import { computed, defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { useFileStore } from '@/store';
import { t } from '@/i18n';
import type { EntryType } from '@/types/directory';
import './file-context-menu.css';

export default defineComponent({
  name: 'FileContextMenu',
  props: {
    x: {
      type: Number,
      required: true,
    },
    y: {
      type: Number,
      required: true,
    },
    folder: Boolean,
    filePath: { type: String, required: true },
    menuType: {
      type: String as PropType<'directory' | 'recent'>,
      default: 'directory',
    },
  },
  emits: {
    create: (_parent: string, _type: EntryType) => true,
    save: (_path: string, _saveAs: boolean) => true,
    remove: (_filePath: string) => true,
    copyPath: (_filePath: string) => true,
    openInExplorer: (_filePath: string) => true,
  },
  setup(props, { emit }) {
    const files = useFileStore();
    const draft = computed(() => props.filePath === files.untitledDraft?.path);
    const canSave = computed(
      () => !props.folder && (draft.value || (props.filePath === files.currentFilePath && files.dirty)),
    );
    const menuPosition = computed(() => {
      const padding = 8;
      const estimatedWidth = 180;
      const rows =
        1 + Number(props.folder) + Number(canSave.value) + (draft.value ? 0 : props.menuType === 'recent' ? 3 : 2);
      const estimatedHeight = 14 + rows * 34;
      const maxLeft = Math.max(padding, window.innerWidth - estimatedWidth - padding);
      const maxTop = Math.max(padding, window.innerHeight - estimatedHeight - padding);
      return {
        left: `${Math.min(Math.max(props.x, padding), maxLeft)}px`,
        top: `${Math.min(Math.max(props.y, padding), maxTop)}px`,
      };
    });
    return () => (
      <div class="context-menu" style={menuPosition.value} onClick={(event: MouseEvent) => event.stopPropagation()}>
        {canSave.value && (
          <Button block variant="text" class="menu-item" onClick={() => emit('save', props.filePath, false)}>
            {t('menu.save')}
          </Button>
        )}
        {props.folder ? (
          <>
            <Button block variant="text" class="menu-item" onClick={() => emit('create', props.filePath, 'file')}>
              {t('sidebar.newFile')}
            </Button>
            <Button block variant="text" class="menu-item" onClick={() => emit('create', props.filePath, 'directory')}>
              {t('sidebar.newFolder')}
            </Button>
          </>
        ) : (
          <Button block variant="text" class="menu-item" onClick={() => emit('save', props.filePath, true)}>
            {t('menu.saveAs')}
          </Button>
        )}
        {!draft.value && (
          <>
            {props.menuType === 'recent' ? (
              <Button block variant="text" class="menu-item" onClick={() => emit('remove', props.filePath)}>
                {t('sidebar.remove')}
              </Button>
            ) : null}
            <Button block variant="text" class="menu-item" onClick={() => emit('copyPath', props.filePath)}>
              {t('sidebar.copyPath')}
            </Button>
            <Button block variant="text" class="menu-item" onClick={() => emit('openInExplorer', props.filePath)}>
              {t('sidebar.reveal')}
            </Button>
          </>
        )}
      </div>
    );
  },
});

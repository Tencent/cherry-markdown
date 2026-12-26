import { Button } from 'tdesign-vue-next/es/button';
import { computed, defineComponent, type PropType } from 'vue';
import type { FileInfo } from '../types';
import { t } from '../../i18n';

export default defineComponent({
  name: 'ContextMenuList',
  props: {
    file: {
      type: Object as PropType<FileInfo | null>,
      default: null,
    },
    menuType: {
      type: String as PropType<'directory' | 'recent'>,
      default: 'directory',
    },
  },
  emits: {
    remove: (_filePath: string) => true,
    copyPath: (_filePath: string) => true,
    openInExplorer: (_filePath: string) => true,
  },
  setup(props, { emit }) {
    const filePath = computed(() => props.file?.path ?? '');
    return () => (
      <div>
        {props.menuType === 'recent' ? (
          <Button block variant="text" class="menu-item" onClick={() => emit('remove', filePath.value)}>
            {t('sidebar.remove')}
          </Button>
        ) : null}
        <Button block variant="text" class="menu-item" onClick={() => emit('copyPath', filePath.value)}>
          {t('sidebar.copyPath')}
        </Button>
        <Button block variant="text" class="menu-item" onClick={() => emit('openInExplorer', filePath.value)}>
          {t('sidebar.reveal')}
        </Button>
      </div>
    );
  },
});

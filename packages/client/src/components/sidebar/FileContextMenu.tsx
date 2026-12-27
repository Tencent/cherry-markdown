import { computed, defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { t } from '../../i18n';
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
    filePath: { type: String, required: true },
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
    const menuPosition = computed(() => {
      const padding = 8;
      const estimatedWidth = 180;
      const estimatedHeight = props.menuType === 'recent' ? 116 : 82;
      const maxLeft = Math.max(padding, window.innerWidth - estimatedWidth - padding);
      const maxTop = Math.max(padding, window.innerHeight - estimatedHeight - padding);
      return {
        left: `${Math.min(Math.max(props.x, padding), maxLeft)}px`,
        top: `${Math.min(Math.max(props.y, padding), maxTop)}px`,
      };
    });
    return () => (
      <div class="context-menu" style={menuPosition.value} onClick={(event: MouseEvent) => event.stopPropagation()}>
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
      </div>
    );
  },
});

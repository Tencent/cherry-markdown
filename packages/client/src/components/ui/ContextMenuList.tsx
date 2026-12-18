import { computed, defineComponent, h, type PropType } from 'vue';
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

    return () =>
      h('div', [
        props.menuType === 'recent'
          ? h('div', { class: 'menu-item', onClick: () => emit('remove', filePath.value) }, t('从列表中移除'))
          : null,
        h('div', { class: 'menu-item', onClick: () => emit('copyPath', filePath.value) }, t('复制文件路径')),
        h(
          'div',
          { class: 'menu-item', onClick: () => emit('openInExplorer', filePath.value) },
          t('在资源管理器中打开'),
        ),
      ]);
  },
});

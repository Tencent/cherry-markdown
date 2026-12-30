import SidebarFileName from './SidebarFileName';
import { defineComponent, type PropType, type VNode } from 'vue';
import { LoadingIcon } from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import { ArrowIcon, FileIcon, FolderIcon } from '@/components/icons';
import type { DirectoryNode as DirectoryNodeType } from '@/types/directory';

export const directoryTreeEmits = {
  toggleDirectory: (_path: string) => true,
  openFile: (_path: string) => true,
  contextMenu: (_event: MouseEvent, _path: string, _folder: boolean) => true,
};

export default defineComponent({
  name: 'DirectoryNode',
  props: {
    node: {
      type: Object as PropType<DirectoryNodeType>,
      required: true,
    },
    currentFilePath: {
      type: String as PropType<string | null>,
      default: null,
    },
  },
  emits: directoryTreeEmits,
  setup(props, { emit }) {
    const renderDirectory = (node: DirectoryNodeType): VNode => (
      <div
        class={[
          'directory-item',
          {
            expanded: node.expanded,
            hidden: node.hidden,
          },
        ]}
      >
        <button
          type="button"
          class="directory-header"
          aria-expanded={node.expanded}
          aria-busy={node.loading}
          title={node.name}
          data-path={node.path}
          onClick={() => emit('toggleDirectory', node.path)}
          onContextmenu={(event: MouseEvent) => emit('contextMenu', event, node.path, true)}
        >
          <span class="directory-arrow">
            {node.loading ? (
              <LoadingIcon size="14px" aria-label={t('sidebar.loading')} />
            ) : (
              <ArrowIcon size={12} direction={node.expanded ? 'down' : 'right'} />
            )}
          </span>
          <span class="directory-icon">
            <FolderIcon size={14} />
          </span>
          <span class="directory-name">{node.name}</span>
        </button>
        {node.expanded ? (
          <div class="directory-children">
            {!node.loading && !node.children?.length ? (
              <span class="directory-empty">{t('sidebar.emptyFolder')}</span>
            ) : (
              node.children?.map(renderNode)
            )}
          </div>
        ) : null}
      </div>
    );
    const renderFile = (node: DirectoryNodeType): VNode => (
      <button
        type="button"
        title={node.name}
        aria-current={node.path === props.currentFilePath ? 'true' : undefined}
        class={[
          'file-item',
          {
            active: node.path === props.currentFilePath,
            hidden: node.hidden,
          },
        ]}
        data-path={node.path}
        onClick={() => emit('openFile', node.path)}
        onContextmenu={(event: MouseEvent) => {
          emit('contextMenu', event, node.path, false);
        }}
      >
        <span class="file-icon">
          <FileIcon size={14} />
        </span>
        <SidebarFileName name={node.name} path={node.path} />
      </button>
    );
    const renderNode = (node: DirectoryNodeType): VNode => (
      <div key={node.path} class="directory-node">
        {node.type === 'directory' ? renderDirectory(node) : renderFile(node)}
      </div>
    );
    return () => renderNode(props.node);
  },
});

import { t } from '../i18n';
import { LoadingIcon } from 'tdesign-icons-vue-next';
import { defineComponent, type PropType, type VNode } from 'vue';
import { ArrowIcon, FileIcon, FolderIcon } from './icons';
import type { DirectoryNode as DirectoryNodeType } from '../types/directory';
import './directory.css';

export default defineComponent({
  name: 'DirectoryNode',
  props: {
    node: {
      type: Object as PropType<DirectoryNodeType>,
      required: true,
    },
    depth: {
      type: Number,
      required: true,
    },
    currentFilePath: {
      type: String as PropType<string | null>,
      default: null,
    },
  },
  emits: {
    toggleDirectory: (_dirPath: string, _node: DirectoryNodeType) => true,
    openFile: (_filePath: string) => true,
    contextMenu: (_event: MouseEvent, _file: DirectoryNodeType) => true,
  },
  setup(props, { emit }) {
    const renderDirectory = (node: DirectoryNodeType, depth: number): VNode => (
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
          onClick={() => emit('toggleDirectory', node.path, node)}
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
              node.children?.map((child) => renderNode(child, depth + 1))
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
          event.preventDefault();
          emit('contextMenu', event, node);
        }}
      >
        <span class="file-icon">
          <FileIcon size={14} />
        </span>
        <span class="file-name">{node.name}</span>
      </button>
    );
    const renderNode = (node: DirectoryNodeType, depth: number): VNode => (
      <div key={node.path} class={['directory-node', `depth-${depth}`]}>
        {node.type === 'directory' ? renderDirectory(node, depth) : renderFile(node)}
      </div>
    );
    return () => renderNode(props.node, props.depth);
  },
});

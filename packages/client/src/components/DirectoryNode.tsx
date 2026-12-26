import { defineComponent, type PropType, type VNode } from 'vue';
import { ArrowIcon, FileIcon, FolderIcon } from './icons';
import type { DirectoryNode as DirectoryNodeType } from './types';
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
        <div class="directory-header" data-path={node.path} onClick={() => emit('toggleDirectory', node.path, node)}>
          <div class="directory-icon">
            <FolderIcon size={14} />
          </div>
          <div class="directory-name">{node.name}</div>
          <div class="directory-arrow">
            <ArrowIcon size={12} direction={node.expanded ? 'down' : 'right'} />
          </div>
        </div>
        {node.expanded ? (
          <div class="directory-children">{node.children?.map((child) => renderNode(child, depth + 1))}</div>
        ) : null}
      </div>
    );
    const renderFile = (node: DirectoryNodeType): VNode => (
      <div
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
        <div class="file-icon">
          <FileIcon size={14} />
        </div>
        <div class="file-name">{node.name}</div>
      </div>
    );
    const renderNode = (node: DirectoryNodeType, depth: number): VNode => (
      <div key={node.path} class={['directory-node', `depth-${depth}`]}>
        {node.type === 'directory' ? renderDirectory(node, depth) : renderFile(node)}
      </div>
    );
    return () => renderNode(props.node, props.depth);
  },
});

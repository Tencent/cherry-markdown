import { defineComponent, type PropType } from 'vue';
import DirectoryNode, { directoryTreeEmits } from './DirectoryNode';
import type { DirectoryNode as DirectoryNodeType } from '@/types/directory';
import './directory.css';

export default defineComponent({
  name: 'DirectoryTree',
  props: {
    nodes: {
      type: Array as PropType<DirectoryNodeType[]>,
      required: true,
    },
    currentFilePath: {
      type: String as PropType<string | null>,
      default: null,
    },
  },
  emits: directoryTreeEmits,
  setup(props, { emit }) {
    return () => (
      <div class="directory-tree" role="tree">
        {props.nodes.map((node) => (
          <DirectoryNode
            key={node.path}
            node={node}
            currentFilePath={props.currentFilePath}
            onToggleDirectory={(path) => emit('toggleDirectory', path)}
            onOpenFile={(path: string) => emit('openFile', path)}
            onContextMenu={(event, path, folder) => emit('contextMenu', event, path, folder)}
          />
        ))}
      </div>
    );
  },
});

import { defineComponent, type PropType } from 'vue';
import type { ClientEditor } from './composables/useEditorAdapter';
import DocumentStats from './status-bar/DocumentStats';
import FileStatus from './status-bar/FileStatus';
import VersionStatus from './status-bar/VersionStatus';
import ViewControls from './status-bar/ViewControls';
import './status-bar.css';

export default defineComponent({
  name: 'StatusBar',
  props: {
    editor: { type: Object as PropType<ClientEditor>, required: true },
    unsaved: Boolean,
    lastAutoSavedAt: { type: Number as PropType<number | null>, default: null },
    hasVersion: Boolean,
  },
  emits: { openVersionHistory: () => true },
  setup(props, { emit }) {
    return () => (
      <footer class="status-bar">
        <FileStatus unsaved={props.unsaved} />
        <ViewControls editor={props.editor} />
        <div class="status-right">
          <VersionStatus
            lastAutoSavedAt={props.lastAutoSavedAt}
            hasVersion={props.hasVersion}
            onOpenVersionHistory={() => emit('openVersionHistory')}
          />
          <DocumentStats editor={props.editor} />
        </div>
      </footer>
    );
  },
});

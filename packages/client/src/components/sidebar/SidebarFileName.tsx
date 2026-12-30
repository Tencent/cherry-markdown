import { defineComponent } from 'vue';
import UnsavedDot from '../common/UnsavedDot';
import { useFileStore } from '@/store';

export default defineComponent({
  name: 'SidebarFileName',
  props: {
    path: { type: String, required: true },
    name: { type: String, required: true },
  },
  setup(props) {
    const files = useFileStore();
    return () => (
      <span class="sidebar-file-name">
        <span class="file-name">{props.name}</span>
        {files.unsavedPaths.has(props.path) && <UnsavedDot />}
      </span>
    );
  },
});

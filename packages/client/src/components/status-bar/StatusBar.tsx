import { defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import FocusWidth from './FocusWidth';
import { FocusIcon } from '../icons';
import { t } from '../../i18n';
import { usePreferencesStore } from '../../store';
import DocumentStats from './DocumentStats';
import FileStatus from './FileStatus';
import VersionStatus from './VersionStatus';
import ViewControls from './ViewControls';
import type { ClientEditor } from '../../composables/useEditorAdapter';
import './status-bar.css';

export default defineComponent({
  name: 'StatusBar',
  props: {
    editor: { type: Object as PropType<ClientEditor>, required: true },
    unsaved: Boolean,
    lastAutoSavedAt: { type: Number as PropType<number | null>, default: null },
    hasVersion: Boolean,
  },
  emits: { openVersionHistory: () => true, openSettings: () => true },
  setup(props, { emit }) {
    const preferences = usePreferencesStore();
    return () => {
      const label = t(preferences.focusMode ? 'status.focusOn' : 'status.focus');
      return (
        <footer class="status-bar">
          <FileStatus unsaved={props.unsaved} />
          <div class="status-center">
            <ViewControls editor={props.editor} />
            {props.editor.showFocusWidth.value && <FocusWidth onCustomize={() => emit('openSettings')} />}
          </div>
          <div class="status-right">
            <Button
              variant="text"
              size="small"
              class="status-action"
              {...{ title: label, 'aria-label': label }}
              aria-pressed={preferences.focusMode}
              onClick={() => preferences.setFocusMode(!preferences.focusMode)}
            >
              <FocusIcon />
              <span class="status-action-label">{label}</span>
            </Button>
            {!preferences.focusMode && (
              <VersionStatus
                lastAutoSavedAt={props.lastAutoSavedAt}
                hasVersion={props.hasVersion}
                onOpenVersionHistory={() => emit('openVersionHistory')}
              />
            )}
            <DocumentStats editor={props.editor} />
          </div>
        </footer>
      );
    };
  },
});

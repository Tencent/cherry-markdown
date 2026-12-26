import { defineComponent, type PropType } from 'vue';
import { SettingIcon } from 'tdesign-icons-vue-next';
import { Button } from 'tdesign-vue-next/es/button';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import { usePreferencesStore } from '../store';
import { t } from '../i18n';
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
  emits: { openVersionHistory: () => true, openSettings: () => true },
  setup(props, { emit }) {
    const preferences = usePreferencesStore();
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
          {preferences.focusMode && (
            <Tooltip placement="top" content={t('common.settings')}>
              <Button
                class="status-action"
                variant="text"
                size="small"
                aria-label={t('common.settings')}
                onClick={() => emit('openSettings')}
              >
                <SettingIcon size="16px" />
              </Button>
            </Tooltip>
          )}
        </div>
      </footer>
    );
  },
});

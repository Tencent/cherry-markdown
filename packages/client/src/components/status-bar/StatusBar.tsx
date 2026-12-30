import type { SnapshotState } from '@/services/snapshotQueue';
import { defineComponent, ref, watch, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import FocusWidth from './FocusWidth';
import { AiEdit1Icon, ChevronUpIcon } from 'tdesign-icons-vue-next';
import { useAi } from '@/composables/useAi';
import { FocusIcon } from '@/components/icons';
import { t } from '@/i18n';
import { usePreferencesStore } from '@/store';
import DocumentStats from './DocumentStats';
import FileStatus from './FileStatus';
import VersionStatus from './VersionStatus';
import ViewControls from './ViewControls';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import './status-bar.css';

export default defineComponent({
  name: 'StatusBar',
  props: {
    editor: { type: Object as PropType<ClientEditor>, required: true },
    unsaved: Boolean,
    snapshotState: { type: String as PropType<SnapshotState>, default: 'idle' },
    lastAutoSavedAt: { type: Number as PropType<number | null>, default: null },
    historyOpen: Boolean,
  },
  emits: { toggleVersionHistory: () => true, openSettings: () => true },
  setup(props, { emit }) {
    const preferences = usePreferencesStore();
    const ai = useAi();
    const slow = ref(false);
    watch(
      ai.completing,
      (pending, _, cleanup) => {
        slow.value = false;
        if (!pending) return;
        const timer = setTimeout(() => (slow.value = true), 3000);
        cleanup(() => clearTimeout(timer));
      },
      { immediate: true },
    );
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
            <VersionStatus
              snapshotState={props.snapshotState}
              lastAutoSavedAt={props.lastAutoSavedAt}
              historyOpen={props.historyOpen}
              onToggleVersionHistory={() => emit('toggleVersionHistory')}
            />
            <DocumentStats editor={props.editor} />
            <Button
              variant="text"
              size="small"
              class="status-action status-completion"
              aria-busy={ai.completing.value}
              aria-pressed={ai.enabled.value}
              {...{
                title: ai.completing.value ? t('ai.completing') : t(ai.enabled.value ? 'ai.ghostOn' : 'ai.ghostOff'),
                'aria-label': t('ai.ghost'),
              }}
              onClick={ai.toggle}
            >
              {ai.completing.value ? <span class="completion-spinner" aria-hidden="true" /> : <AiEdit1Icon />}
              <span class="status-action-label">
                {ai.completing.value ? t(slow.value ? 'ai.waiting' : 'ai.completingShort') : t('ai.ghost')}
              </span>
            </Button>
            <Button
              variant="text"
              size="small"
              shape="square"
              aria-label={t('settings.completion')}
              {...{ title: t('settings.completion') }}
              onClick={() => ai.open('completion')}
            >
              <ChevronUpIcon />
            </Button>
          </div>
        </footer>
      );
    };
  },
});

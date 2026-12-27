import { Button } from 'tdesign-vue-next/es/button';
import { defineComponent, onMounted, onUnmounted, ref, watch } from 'vue';
import EditorTools from './components/EditorTools';
import SidePanelManager from './components/SidePanelManager';
import StatusBar from './components/StatusBar';
import SettingsDialog from './components/ui/SettingsDialog';
import ToastContainer from './components/ui/ToastContainer';
import VersionHistoryDialog from './components/ui/VersionHistoryDialog';
import { useAppEvents } from './composables/useAppEvents';
import { useAppFileOperations } from './composables/useAppFileOperations';
import { useAppWindowLifecycle } from './composables/useAppWindowLifecycle';
import { useDocumentRecovery } from './composables/useDocumentRecovery';
import { useEditorAdapter } from './composables/useEditorAdapter';
import { useEditorFocus } from './composables/useEditorFocus';
import { provideEditorPanels } from './composables/useEditorPanels';
import { provideOpenFile } from './composables/useFileManager';
import { useLocalVersioning } from './composables/useLocalVersioning';
import { setUILocale, t } from './i18n';
import { useFileStore, usePreferencesStore } from './store';
import './styles/app.css';

export default defineComponent({
  name: 'App',
  setup() {
    const fileStore = useFileStore();
    const preferences = usePreferencesStore();

    const localVersioning = useLocalVersioning();
    watch(
      () => preferences.display.locale,
      (locale) => setUILocale(locale),
      { immediate: true },
    );
    watch(
      () => preferences.display.contentFontSize,
      (px) => document.body.style.setProperty('--client-content-font-size', `${px}px`),
      { immediate: true },
    );
    const editor = useEditorAdapter({ onContentChanged: (markdown) => fileOperations.edited(markdown) });
    const fileOperations = useAppFileOperations({
      editor,
      versions: localVersioning,
      updateTitle: (path, dirty) => windowLifecycle.updateTitle(path, dirty),
    });
    const windowLifecycle = useAppWindowLifecycle({
      prepareClose: fileOperations.prepareClose,
    });
    const ready = ref(false);
    const settingsDialogVisible = ref(false);
    const settingsSection = ref<'general' | 'editor'>('general');
    const openSettings = (section: 'general' | 'editor' = 'general') => {
      settingsSection.value = section;
      settingsDialogVisible.value = true;
    };

    const { historyDialogVisible, maybePromptRestore, openHistory, handleVersionApply, removeHistory } =
      useDocumentRecovery(editor, fileOperations, localVersioning);
    const dialogOpen = () => settingsDialogVisible.value || historyDialogVisible.value;
    const { emptyPreview, focusDocument } = useEditorFocus(editor, ready, fileOperations.closing, dialogOpen);
    const panel = provideEditorPanels(editor, dialogOpen);
    watch(
      [
        settingsDialogVisible,
        historyDialogVisible,
        editor.activeEngine,
        () => preferences.focusMode,
        () => fileStore.currentFilePath,
      ],
      () => {
        panel.value = null;
      },
    );

    const newDocument = async () => {
      if (await fileOperations.newFile()) focusDocument();
    };
    const openDocument = async (path?: string, bumpRecent = true) => {
      if ((await fileOperations.openFile(path, bumpRecent)) && fileStore.currentFilePath) {
        focusDocument();
        await maybePromptRestore(fileStore.currentFilePath);
      }
    };
    provideOpenFile(openDocument);
    const appEvents = useAppEvents({
      canUseFileMenu: () => ready.value && !fileOperations.closing.value && !dialogOpen(),
      openDocument,
      commands: {
        new_file: newDocument,
        open_file: () => openDocument(),
        save: fileOperations.saveMarkdown,
        save_as: fileOperations.saveAsNewMarkdown,
      },
    });
    onMounted(async () => {
      if (!(await editor.run(editor.initEditor))) return;
      await windowLifecycle.mountWindowLifecycle();
      const restore = fileOperations.restoreInitialFile();
      await Promise.all([restore, appEvents.registerTauriEvents()]);
      ready.value = true;
      if (fileStore.currentFilePath) await maybePromptRestore(fileStore.currentFilePath);
    });
    onUnmounted(async () => {
      windowLifecycle.cleanupWindowLifecycle();
      await appEvents.cleanupAll();
      await editor.run(editor.disposeEditor);
    });
    return () => (
      <div class="app-container" inert={!ready.value || fileOperations.closing.value}>
        <SidePanelManager onNewFile={newDocument} onOpenSettings={openSettings} />
        <div class="editor-container">
          <div id="markdown-editor" inert={editor.switching.value} />
          <div
            id="milkdown-editor"
            inert={editor.switching.value}
            style={{ '--empty-editor-hint': JSON.stringify(t('editor.placeholder')) }}
          />
          {ready.value &&
            !editor.switching.value &&
            editor.activeViewMode.value === 'previewOnly' &&
            !editor.content.value && (
              <div class="empty-preview" ref={emptyPreview}>
                <span>{t('editor.emptyPreview')}</span>
                <Button variant="outline" onClick={() => editor.applyViewMode('editOnly')}>
                  {t('editor.startEditing')}
                </Button>
              </div>
            )}
          <EditorTools editor={editor} />
          <StatusBar
            unsaved={fileOperations.dirty.value}
            editor={editor}
            lastAutoSavedAt={localVersioning.lastAutoSavedAt.value}
            hasVersion={localVersioning.hasVersion.value}
            onOpenVersionHistory={openHistory}
            onOpenSettings={() => openSettings('editor')}
          />
        </div>
        <ToastContainer />
        <SettingsDialog
          initialSection={settingsSection.value}
          visible={settingsDialogVisible.value}
          onClose={() => {
            settingsDialogVisible.value = false;
          }}
        />
        <VersionHistoryDialog
          visible={historyDialogVisible.value}
          filePath={fileStore.currentFilePath}
          removeHistory={removeHistory}
          onClose={() => {
            historyDialogVisible.value = false;
          }}
          onApply={handleVersionApply}
        />
      </div>
    );
  },
});

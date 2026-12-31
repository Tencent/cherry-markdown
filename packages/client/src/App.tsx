import { defineComponent, onMounted, onUnmounted, ref, watch } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import EditorTools from '@/components/editor-tools/EditorTools';
import AiPanel from '@/components/ai/AiPanel';
import UpdateDialog from '@/components/UpdateDialog';
import { provideUpdater } from '@/composables/useUpdater';
import { provideAi } from '@/composables/useAi';
import Sidebar from '@/components/sidebar/Sidebar';
import StatusBar from '@/components/status-bar/StatusBar';
import SettingsDialog from '@/components/settings/SettingsDialog';
import ToastContainer from '@/components/common/ToastContainer';
import ReviewWorkspace from '@/components/review/ReviewWorkspace';
import { useReview } from '@/composables/useReview';
import { useFileEvents } from '@/composables/useFileEvents';
import { useDocumentOperations } from '@/composables/useDocumentOperations';
import { useWindowLifecycle } from '@/composables/useWindowLifecycle';
import { useDocumentRecovery } from '@/composables/useDocumentRecovery';
import { useEditorAdapter } from '@/composables/useEditorAdapter';
import { useEditorFocus } from '@/composables/useEditorFocus';
import { provideEditorPanels } from '@/composables/useEditorPanels';
import { provideSidebarFiles } from '@/composables/useSidebarFileActions';
import { useLocalVersioning } from '@/composables/useLocalVersioning';
import { setUILocale, t } from './i18n';
import { useFileStore, usePreferencesStore } from '@/store';
import '@/styles/app.css';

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
    const editor = useEditorAdapter({
      onContentChanged: (markdown) => documentOperations.handleDocumentChange(markdown),
    });
    const documentOperations = useDocumentOperations({
      editor,
      versions: localVersioning,
    });
    const windowLifecycle = useWindowLifecycle({
      prepareClose: documentOperations.prepareClose,
    });
    const ready = ref(false);
    const settingsDialogVisible = ref(false);
    const settingsSection = ref<'general' | 'editor' | 'ai' | 'completion' | 'skills'>('general');
    const openSettings = (section: 'general' | 'editor' | 'ai' | 'completion' | 'skills' = 'general') => {
      settingsSection.value = section;
      settingsDialogVisible.value = true;
    };

    const review = useReview(editor, documentOperations, localVersioning);
    const updateVisible = ref(false);
    const dialogOpen = () => settingsDialogVisible.value || !!review.session.value || updateVisible.value;
    const ai = provideAi(editor, openSettings, dialogOpen, localVersioning.onContentChanged);
    const updater = provideUpdater(updateVisible, {
      enabled: () => preferences.autoCheckUpdates,
      canPrompt: () => !dialogOpen() && !documentOperations.closing.value,
      blocked: () =>
        !!review.session.value ||
        ai.requests.busy() ||
        editor.switching.value ||
        Object.values(ai.generations.status.value).includes('saving'),
      documents: documentOperations,
    });
    const assistantMounted = ref(false);
    watch(
      ai.visible,
      (visible) => {
        if (visible) assistantMounted.value = true;
      },
      { once: true },
    );
    const { maybePromptRestore } = useDocumentRecovery(editor, documentOperations, localVersioning);
    const { emptyPreview, focusDocument } = useEditorFocus(editor, ready, documentOperations.closing, dialogOpen);
    const panel = provideEditorPanels(editor, dialogOpen);
    watch(
      [
        settingsDialogVisible,
        review.session,
        editor.activeEngine,
        () => preferences.focusMode,
        () => fileStore.currentFilePath,
      ],
      () => {
        panel.value = null;
      },
    );

    const newDocument = async () => {
      if (await documentOperations.newFile()) focusDocument();
    };
    const openDocument = async (path?: string, bumpRecent = true) => {
      if ((await documentOperations.openFile(path, bumpRecent)) && fileStore.currentFilePath) {
        focusDocument();
        await maybePromptRestore(fileStore.currentFilePath);
      }
    };
    provideSidebarFiles(openDocument, (path, saveAs) => {
      if (dialogOpen()) return;
      if (saveAs) void documentOperations.saveFileAs(path);
      else if (path === fileStore.currentFilePath || path === fileStore.untitledDraft?.path)
        void documentOperations.saveMarkdown();
    });
    const fileEvents = useFileEvents({
      canUseFileShortcuts: () => ready.value && !documentOperations.closing.value && !dialogOpen(),
      openDocument,
      commands: {
        new_file: newDocument,
        open_file: () => openDocument(),
        save: documentOperations.saveMarkdown,
        save_as: documentOperations.saveAsNewMarkdown,
      },
    });
    onMounted(async () => {
      if (!(await editor.run(editor.initEditor))) return;
      await windowLifecycle.mountWindowLifecycle();
      const restore = documentOperations.restoreInitialFile();
      await Promise.all([restore, fileEvents.registerTauriEvents()]);
      ready.value = true;
      if (fileStore.currentFilePath) await maybePromptRestore(fileStore.currentFilePath);
      void updater.start();
    });
    onUnmounted(async () => {
      windowLifecycle.cleanupWindowLifecycle();
      fileEvents.cleanupAll();
      await editor.run(editor.disposeEditor);
    });
    return () => (
      <div class="app-container" inert={!ready.value || documentOperations.closing.value}>
        <Sidebar
          onSaveAs={() => void documentOperations.saveAsNewMarkdown()}
          onNewFile={newDocument}
          onOpenSettings={openSettings}
        />
        <div
          class={[
            'editor-container',
            {
              'native-review':
                review.session.value && !review.history.value && editor.activeViewMode.value !== 'previewOnly',
            },
          ]}
        >
          <div
            id="markdown-editor"
            inert={
              editor.switching.value ||
              review.saving.value ||
              (!!review.session.value && (review.history.value || editor.activeViewMode.value === 'previewOnly'))
            }
          />
          <div
            id="milkdown-editor"
            inert={
              editor.switching.value ||
              review.saving.value ||
              (!!review.session.value && (review.history.value || editor.activeViewMode.value === 'previewOnly'))
            }
            style={{ '--client-empty-editor-hint': JSON.stringify(t('editor.placeholder')) }}
          />
          {ready.value &&
            !editor.switching.value &&
            editor.activeViewMode.value === 'previewOnly' &&
            !review.session.value &&
            !editor.content.value && (
              <div class="empty-preview" ref={emptyPreview}>
                <span>{t('editor.emptyPreview')}</span>
                <Button variant="outline" onClick={() => editor.applyViewMode('editOnly')}>
                  {t('editor.startEditing')}
                </Button>
              </div>
            )}
          {review.session.value ? (
            <ReviewWorkspace
              editor={editor}
              review={review}
              onAi={() => {
                review.close();
                ai.visible.value = true;
              }}
            />
          ) : (
            <EditorTools editor={editor} />
          )}
          <StatusBar
            editor={editor}
            snapshotState={localVersioning.snapshotState.value}
            lastAutoSavedAt={localVersioning.lastAutoSavedAt.value}
            historyOpen={!!review.session.value && review.history.value}
            onToggleVersionHistory={() => review.open()}
            onOpenSettings={() => openSettings('editor')}
          />
        </div>
        {assistantMounted.value && (
          <AiPanel
            editor={editor}
            onReview={review.open}
            onInserted={(original, model) => {
              const content = editor.getMarkdown();
              if (content !== original) localVersioning.onContentChanged(content, model);
              review.offerUndo(original, t('ai.inserted'));
            }}
            active={ai.visible.value && !review.session.value}
          />
        )}
        <ToastContainer />
        <UpdateDialog />
        <SettingsDialog
          onTryCompletion={() => {
            if (editor.activeViewMode.value === 'previewOnly') editor.applyViewMode('editOnly');
            void editor.run(async () => editor.focus());
          }}
          initialSection={settingsSection.value}
          visible={settingsDialogVisible.value}
          onClose={() => {
            settingsDialogVisible.value = false;
          }}
        />
      </div>
    );
  },
});

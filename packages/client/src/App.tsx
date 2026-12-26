import { Button } from 'tdesign-vue-next/es/button';
import { defineComponent, onMounted, onUnmounted, ref, watch } from 'vue';
import { provideEditorPanels } from './components/composables/useEditorPanels';
import EditorTools from './components/EditorTools';
import SidePanelManager from './components/SidePanelManager';
import SettingsDialog from './components/ui/SettingsDialog';
import StatusBar from './components/StatusBar';
import { useAppEvents } from './components/composables/useAppEvents';
import { useAppFileOperations } from './components/composables/useAppFileOperations';
import { useAppWindowLifecycle } from './components/composables/useAppWindowLifecycle';
import { useEditorAdapter } from './components/composables/useEditorAdapter';
import { useLocalVersioning } from './components/composables/useLocalVersioning';
import ToastContainer from './components/ui/ToastContainer';
import VersionHistoryDialog from './components/ui/VersionHistoryDialog';
import { useFileStore, usePreferencesStore } from './store';
import { notifyInfo } from './utils/notifications';
import { setUILocale, t } from './i18n';
import { toast } from './components/composables/useToast';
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
      checkUnsavedChanges: () => {
        editor.getMarkdown();
        return fileOperations.dirty.value;
      },
      prepareClose: fileOperations.prepareClose,
    });
    const ready = ref(false);
    let historyRevision = 0;
    const settingsDialogVisible = ref(false);
    const settingsSection = ref<'general' | 'editor'>('general');
    const openSettings = (section: 'general' | 'editor' = 'general') => {
      settingsSection.value = section;
      settingsDialogVisible.value = true;
    };

    // 历史版本对话框（本地版本浏览器）
    const historyDialogVisible = ref(false);
    const panel = provideEditorPanels(editor, () => settingsDialogVisible.value || historyDialogVisible.value);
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

    // 当前“发现更新的本地版本”提示 toast 的 id：切换文件时用于关闭旧提示
    let restoreToastId = -1;

    // 简短格式化：MM/DD HH:mm
    const formatShort = (ts: number): string => {
      const d = new Date(ts);
      const pad = (n: number): string => String(n).padStart(2, '0');
      return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    /**
     * 打开文件后：若本地版本比磁盘新，通过“带操作按钮的消息提醒”提示用户，
     * 不阻塞界面。用户可以点击“应用本地版本”按钮进行恢复，或忽略。
     *
     * 若本地版本内容与磁盘当前内容完全一致，则跳过提示（内容无差异，恢复无意义）。
     */
    const maybePromptRestore = async (filePath: string): Promise<void> => {
      try {
        const revision = fileOperations.revision.value;
        const newer = await localVersioning.checkNewerLocalVersion(filePath);
        if (!newer || revision !== fileOperations.revision.value || filePath !== fileStore.currentFilePath) return;
        // 编辑器会话保留刚载入的原始 Markdown，无需为恢复提示再次读盘。
        if (fileOperations.dirty.value || editor.content.value === newer.content) return;
        const { diskMtime } = newer;
        const localLabel = formatShort(newer.updatedAt);
        const diskLabel = diskMtime ? formatShort(diskMtime) : '-';
        const versionContent = newer.content;
        const targetPath = filePath;

        // 弹新提示前先关闭上一个未消失的提示，避免叠加
        if (restoreToastId !== -1) {
          toast.remove(restoreToastId);
          restoreToastId = -1;
        }
        restoreToastId = toast.action(
          t('recovery.newer', {
            local: localLabel,
            disk: diskLabel,
          }),
          {
            label: t('recovery.apply'),
            onClick: () => {
              restoreToastId = -1;
              // 若切换到其他文件后再点，则不做覆盖，避免误伤
              if (fileStore.currentFilePath !== targetPath) {
                toast.warning(t('recovery.changed'));
                return;
              }
              void fileOperations.applyVersion(versionContent, revision).then((applied) => {
                if (applied) notifyInfo(t('recovery.applied'));
              });
            },
          },
          {
            type: 'warning',
            duration: 10000,
          },
        );
      } catch (err) {
        console.warn('[App] maybePromptRestore failed:', err);
      }
    };
    const handleVersionApply = (content: string) => {
      void fileOperations.applyVersion(content, historyRevision).then((applied) => {
        if (!applied) return;
        historyDialogVisible.value = false;
        notifyInfo(t('recovery.historyApplied'));
      });
    };
    const openHistory = () => {
      void editor.run(async () => {
        editor.getMarkdown();
        if (!(await localVersioning.flushNow())) return;
        historyRevision = fileOperations.revision.value;
        historyDialogVisible.value = true;
      });
    };
    const emptyPreview = ref<HTMLElement | null>(null);
    const focusDocument = () => {
      if (
        !ready.value ||
        editor.switching.value ||
        fileOperations.closing.value ||
        settingsDialogVisible.value ||
        historyDialogVisible.value
      )
        return;
      if (editor.activeViewMode.value === 'previewOnly') emptyPreview.value?.querySelector('button')?.focus();
      else editor.focus();
    };
    // 等分段控件完成原生 radio 的焦点处理，且新编辑器已经解除 inert。
    watch(
      [ready, editor.activeViewMode, editor.focusMode, editor.switching],
      (_current, _previous, onCleanup) => {
        const frame = requestAnimationFrame(focusDocument);
        onCleanup(() => cancelAnimationFrame(frame));
      },
      { flush: 'post' },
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
    // 切换文件时，立即关闭上一份文件残留的“发现更新的本地版本”提示。
    // 若新文件也存在更新的本地版本，maybePromptRestore 会再弹一个新 toast。
    watch(
      () => fileStore.currentFilePath,
      () => {
        historyDialogVisible.value = false;
        if (restoreToastId !== -1) {
          toast.remove(restoreToastId);
          restoreToastId = -1;
        }
      },
    );
    const appEvents = useAppEvents({
      onOpenFileFromSidebar: ({ detail }) => openDocument(detail.filePath, detail.bumpRecent),
      canUseFileMenu: () =>
        ready.value && !fileOperations.closing.value && !settingsDialogVisible.value && !historyDialogVisible.value,
      tauriHandlers: {
        onNewFile: newDocument,
        onOpenFile: () => openDocument(),
        onOpenFilePath: openDocument,
        onSave: () => {
          void fileOperations.saveMarkdown();
        },
        onSaveAs: () => {
          void fileOperations.saveAsNewMarkdown();
        },
        onToggleToolbar: editor.toggleToolbar,
      },
    });
    onMounted(async () => {
      if (!(await editor.run(editor.initEditor))) return;
      await windowLifecycle.mountWindowLifecycle();
      const restore = fileOperations.restoreInitialFile();
      appEvents.registerWindowEvents();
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
          removeHistory={(version) => fileOperations.removeHistory(version, historyRevision)}
          onClose={() => {
            historyDialogVisible.value = false;
          }}
          onApply={handleVersionApply}
        />
      </div>
    );
  },
});

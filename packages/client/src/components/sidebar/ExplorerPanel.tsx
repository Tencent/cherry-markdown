import { computed, defineComponent, nextTick } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { useDirectoryStore, useFileStore } from '../../store';
import { notifyInfo, notifyError } from '../../utils/notifications';
import { t } from '../../i18n';
import { extractFileName } from '../../utils/normalizePath';
import { openDirectoryDialog } from '../../services/fileSystem';
import { useSidebarFileActions } from '../../composables/useSidebarFileActions';
import FileContextMenu from './FileContextMenu';
import DirectoryTree from './DirectoryTree';
import { useDirectoryTree } from '../../composables/useDirectoryTree';
import './panels.css';

const cssEscape = (value: string): string => {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/"/g, '\\"');
};
export default defineComponent({
  name: 'ExplorerPanel',
  setup(_, { expose }) {
    const fileStore = useFileStore();
    const directoryStore = useDirectoryStore();
    const { nodes, currentDirPath, failedRoot, loading, loadTree, toggleDirectory, revealFileInTree } =
      useDirectoryTree();
    const path = computed(() => failedRoot.value?.path ?? currentDirPath.value);
    const folderName = computed(() => (path.value ? extractFileName(path.value) || path.value : ''));
    const { contextMenu, copyFilePath, openInExplorer, showContextMenu, openFile } = useSidebarFileActions();
    const openDirectory = async (): Promise<void> => {
      const result = await openDirectoryDialog();
      if (!result.success || !result.data) {
        if (result.error && result.error !== t('file.cancelled')) notifyError(result.error);
        return;
      }
      await loadTree(result.data);
    };
    const refreshDirectory = async (): Promise<void> => {
      if (!path.value) {
        await openDirectory();
        return;
      }
      await loadTree(path.value);
    };
    const revealCurrentFile = async (): Promise<void> => {
      const currentPath = fileStore.currentFilePath;
      if (!currentPath) {
        notifyInfo(t('sidebar.noOpenFile'));
        return;
      }
      const target = await revealFileInTree(currentPath);
      if (currentPath !== fileStore.currentFilePath) return;
      if (!target) {
        notifyInfo(t('sidebar.outsideFolder'));
        return;
      }
      await nextTick();
      const targetElement = document.querySelector<HTMLElement>(
        `.explorer-panel [data-path="${cssEscape(currentPath)}"]`,
      );
      targetElement?.scrollIntoView({
        block: 'center',
      });
    };
    const restore = async (): Promise<void> => {
      if (directoryStore.currentPath) {
        await loadTree(directoryStore.currentPath);
      }
    };
    const renderDraftFile = () => {
      const draft = fileStore.untitledDraft;
      if (!draft) return null;
      return (
        <section class="draft-section">
          <div class="recent-group-title">
            <span>{t('sidebar.temporary')}</span>
            <span>{t('sidebar.unsaved')}</span>
          </div>
          <ul class="draft-list">
            <li
              class={[
                'draft-file',
                {
                  active: !fileStore.currentFilePath,
                },
              ]}
              title={t('sidebar.newFileHint')}
            >
              <div class="file-row">
                <span class="file-name">{draft.name}</span>
                <span class="file-time">{t('sidebar.unsaved')}</span>
              </div>
              <div class="file-path">{t('sidebar.temporaryHint')}</div>
            </li>
          </ul>
        </section>
      );
    };
    expose({
      openDirectory,
      refreshDirectory,
      revealCurrentFile,
    });
    void restore();
    const renderBody = () => {
      if (loading.value) {
        return <div class="empty-state">{t('sidebar.loading')}</div>;
      }
      if (failedRoot.value) {
        return (
          <div class="empty-state actionable" role="status">
            <p>{t(`sidebar.path.${failedRoot.value.reason}`, { name: folderName.value })}</p>
            <Button theme="primary" onClick={() => void openDirectory()}>
              {t('sidebar.openFolder')}
            </Button>
            <Button variant="text" onClick={() => void refreshDirectory()}>
              {t('sidebar.retry')}
            </Button>
          </div>
        );
      }
      if (!nodes.value.length && !fileStore.untitledDraft) {
        return (
          <div class="empty-state actionable">
            <p>{currentDirPath.value ? t('sidebar.emptyFolder') : t('sidebar.chooseFolder')}</p>
            <Button theme="primary" type="button" onClick={() => void openDirectory()}>
              {t('sidebar.openFolder')}
            </Button>
          </div>
        );
      }
      return (
        <div class="tree-wrapper">
          {renderDraftFile()}
          {nodes.value.length ? (
            <DirectoryTree
              nodes={nodes.value}
              currentFilePath={fileStore.currentFilePath}
              onToggleDirectory={toggleDirectory}
              onOpenFile={openFile}
              onContextMenu={showContextMenu}
            />
          ) : null}
        </div>
      );
    };
    return () => (
      <div class="explorer-panel">
        <div class="path-bar">
          {path.value ? (
            <span class="path-text" title={path.value}>
              {folderName.value}
            </span>
          ) : (
            <span class="path-placeholder">{t('sidebar.noFolder')}</span>
          )}
        </div>
        {renderBody()}
        {contextMenu.value.visible ? (
          <FileContextMenu
            x={contextMenu.value.x}
            y={contextMenu.value.y}
            filePath={contextMenu.value.path}
            menuType="directory"
            onCopyPath={copyFilePath}
            onOpenInExplorer={openInExplorer}
          />
        ) : null}
      </div>
    );
  },
});

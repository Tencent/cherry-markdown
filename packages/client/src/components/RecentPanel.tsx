import { Button } from 'tdesign-vue-next/es/button';
import { computed, defineComponent, ref } from 'vue';
import { useFileStore } from '../store';
import { t } from '../i18n';
import ContextMenu from './ui/ContextMenu';
import { useFileManager } from './composables/useFileManager';
import type { FileInfo } from './types';
import './panels.css';

const formatTime = (time: FileInfo['lastAccessed']): string => {
  if (!time) return '';
  const date = new Date(time);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};
const formatDateKey = (time: FileInfo['lastAccessed']): string => {
  const date = new Date(time || 0);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const formatDateLabel = (dateKey: string): string => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return t('sidebar.today');
  if (date.toDateString() === yesterday.toDateString()) return t('sidebar.yesterday');
  const weekdays = [
    t('sidebar.sun'),
    t('sidebar.mon'),
    t('sidebar.tue'),
    t('sidebar.wed'),
    t('sidebar.thu'),
    t('sidebar.fri'),
    t('sidebar.sat'),
  ];
  return t('sidebar.date', {
    year,
    month: String(month).padStart(2, '0'),
    day: String(day).padStart(2, '0'),
    weekday: weekdays[date.getDay()],
  });
};
const formatDirectory = (path: string): string => {
  const normalized = path.replace(/\\/g, '/');
  const parts = normalized.split('/');
  parts.pop();
  const directory = parts.join('/');
  if (!directory) return normalized;
  const tail = parts.slice(-2).join('/');
  return tail || directory;
};
export default defineComponent({
  name: 'RecentPanel',
  setup(_, { expose }) {
    const fileStore = useFileStore();
    const {
      sortedRecentFiles,
      currentFilePath,
      openExistingFile,
      openFile,
      openInExplorer,
      copyFilePath,
      removeFromRecent,
      contextMenu,
      showContextMenu,
      hideContextMenu,
    } = useFileManager(fileStore, ref(null));
    const groupedRecentFiles = computed(() => {
      const groups = new Map<string, FileInfo[]>();
      if (fileStore.untitledDraft) {
        groups.set('draft', [fileStore.untitledDraft]);
      }
      for (const file of sortedRecentFiles.value) {
        const key = formatDateKey(file.lastAccessed);
        const group = groups.get(key) || [];
        group.push(file);
        groups.set(key, group);
      }
      return Array.from(groups.entries()).map(([dateKey, files]) => ({
        dateKey,
        label: dateKey === 'draft' ? t('sidebar.temporary') : formatDateLabel(dateKey),
        files,
      }));
    });
    const openRecentFile = async (): Promise<void> => {
      await openExistingFile();
    };
    const openRecent = async (filePath: string): Promise<void> => {
      await openFile(filePath, false, false);
    };
    const isActiveFile = (file: FileInfo): boolean => {
      if (file.isDraft) return !currentFilePath.value;
      return file.path === currentFilePath.value;
    };
    const remove = (filePath: string): void => {
      removeFromRecent(filePath);
      hideContextMenu();
    };
    expose({
      openRecentFile,
    });
    return () => (
      <div class="recent-panel">
        {!sortedRecentFiles.value.length && !fileStore.untitledDraft ? (
          <div class="empty">
            <p>{t('sidebar.emptyRecent')}</p>
            <Button theme="primary" type="button" onClick={() => void openRecentFile()}>
              {t('sidebar.openFile')}
            </Button>
          </div>
        ) : (
          <div class="recent-list">
            {groupedRecentFiles.value.map((group) => (
              <section key={group.dateKey} class="recent-group">
                <div class="recent-group-title">
                  <span>{group.label}</span>
                  <span>
                    {t('sidebar.fileCount', {
                      count: group.files.length,
                    })}
                  </span>
                </div>
                <ul>
                  {group.files.map((file) => (
                    <li
                      key={file.path}
                      class={{
                        active: isActiveFile(file),
                        draft: file.isDraft,
                      }}
                      title={file.isDraft ? t('sidebar.newFileHint') : file.path}
                      onClick={() => {
                        if (!file.isDraft) void openRecent(file.path);
                      }}
                      onContextmenu={(event: MouseEvent) => {
                        if (file.isDraft) return;
                        event.preventDefault();
                        showContextMenu(event, file);
                      }}
                    >
                      <div class="file-row">
                        <span class="file-name">{file.name}</span>
                        <span class="file-time">
                          {file.isDraft ? t('sidebar.unsaved') : formatTime(file.lastAccessed)}
                        </span>
                      </div>
                      <div class="file-path">
                        {file.isDraft ? t('sidebar.temporaryHint') : formatDirectory(file.path)}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {contextMenu.value.visible ? (
          <ContextMenu
            x={contextMenu.value.x}
            y={contextMenu.value.y}
            file={contextMenu.value.file}
            menuType="recent"
            onRemove={remove}
            onCopyPath={copyFilePath}
            onOpenInExplorer={openInExplorer}
            onClose={hideContextMenu}
          />
        ) : null}
      </div>
    );
  },
});

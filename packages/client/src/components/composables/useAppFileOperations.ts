import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import { ref } from 'vue';
import { SUPPORTED_FILE_EXTENSIONS } from '../../constants/files';
import { useFileStore } from '../../store';
import { notifyError, notifyInfo, notifySuccess } from '../../utils/notifications';
import { t } from '../../i18n';
import { classifyPathError, extractFileName, normalizePath } from '../fileUtils';
import type { FileOperationResult } from '../types';
import type { ClientEditor } from './useEditorAdapter';
import type { useLocalVersioning } from './useLocalVersioning';

const MILKDOWN_MAX_BYTES = 200 * 1024;

interface Options {
  editor: Pick<
    ClientEditor,
    'getMarkdown' | 'setMarkdown' | 'activeEngine' | 'switchEngine' | 'scrollPreviewToTop' | 'run'
  >;
  versions: Pick<ReturnType<typeof useLocalVersioning>, 'onContentChanged' | 'flushNow' | 'savedToDisk' | 'beginDraft'>;
  updateTitle: (path: string | null, unsaved: boolean) => Promise<void>;
}

export function useAppFileOperations({ editor, versions, updateTitle }: Options) {
  const files = useFileStore();
  const dirty = ref(false);
  const closing = ref(false);
  const revision = ref(0);

  const setDirty = (value: boolean) => {
    dirty.value = value;
    void updateTitle(files.currentFilePath, value).catch((error) => console.warn('[title]', error));
  };
  const edited = (content: string) => {
    revision.value += 1;
    files.touchUntitledDraft();
    if (!dirty.value) setDirty(true);
    versions.onContentChanged(content);
  };

  // 编辑器事件可能仍在防抖中，离开前直接读取正文，等待写入后再次核对。
  const checkpoint = async () => {
    const before = editor.getMarkdown();
    if (!(await versions.flushNow())) return false;
    if (editor.getMarkdown() !== before) {
      notifyError(t('file.changed'));
      return false;
    }
    return true;
  };

  const prepareClose = () =>
    editor.run(async () => {
      closing.value = true;
      let ready = false;
      try {
        ready = await checkpoint();
        return ready;
      } finally {
        if (!ready) closing.value = false;
      }
    });

  const saveDocument = (saveAs: boolean) =>
    editor.run(async (): Promise<FileOperationResult> => {
      if (closing.value) return { success: false };
      const previous = files.currentFilePath;
      const choosePath = saveAs || !previous;
      try {
        const path = choosePath
          ? await save({ filters: [{ name: 'Cherry Markdown', extensions: SUPPORTED_FILE_EXTENSIONS }] })
          : previous;
        if (!path) return { success: false, error: t('file.saveCancelled') };
        const target = normalizePath(path);
        const content = editor.getMarkdown();
        await writeTextFile(target, content);
        await versions.savedToDisk(previous, content);
        const live = editor.getMarkdown();
        if (choosePath) {
          if (target !== previous) revision.value += 1;
          files.setCurrentFilePath(target);
          files.addRecentFile(target);
        }
        files.markSaved(target);

        if (live === content) setDirty(false);
        else {
          setDirty(true);
          versions.onContentChanged(live);
        }
        notifySuccess(t(choosePath ? 'file.savedAs' : 'file.saved'));
        return { success: true, path: target };
      } catch (error) {
        const message = error instanceof Error ? error.message : t('file.unknownError');
        notifyError(`${t(choosePath ? 'file.saveAsFailed' : 'file.saveFailed')}: ${message}`);
        return { success: false, error: message };
      }
    });

  const load = async (path: string | null, bumpRecent = true, restore = false): Promise<boolean> => {
    if (closing.value) return false;
    const target = path === null ? null : normalizePath(path);
    let content: string;
    try {
      content = target ? await readTextFile(target) : '';
    } catch (error) {
      const failure = classifyPathError(error);
      if (restore && target && !dirty.value) {
        // 无法恢复的文件不能成为空白编辑器的保存目标。权限或挂载问题保留最近记录。
        if (failure === 'missing') files.removeRecentFile(target);
        files.setCurrentFilePath(null);
        setDirty(false);
      }
      const message = t(`file.path.${failure}`, { name: extractFileName(target ?? '') });
      if (restore && failure === 'missing') notifyInfo(message);
      else notifyError(message);
      return false;
    }
    try {
      if (editor.activeEngine.value === 'milkdown') {
        const { size } = new Blob([content]);
        if (size > MILKDOWN_MAX_BYTES) {
          if (!(await editor.switchEngine('cherry'))) return false;
          notifyInfo(t('recovery.largeFile', { size: (size / 1024).toFixed(1), threshold: MILKDOWN_MAX_BYTES / 1024 }));
        }
      }
      if (!(await checkpoint())) return false;
      editor.setMarkdown(content, true);
      revision.value += 1;
      if (target) {
        files.setCurrentFilePath(target);
        if (bumpRecent) files.addRecentFile(target);
      } else {
        versions.beginDraft();
        files.startUntitledDraft();
      }
      setDirty(!target);
      editor.scrollPreviewToTop();
      return true;
    } catch (error) {
      notifyError(t('file.openError', { error: error instanceof Error ? error.message : String(error) }));
      return false;
    }
  };

  const openFile = (path?: string, bumpRecent = true) =>
    editor.run(async () => {
      if (closing.value) return false;
      try {
        const target =
          path ??
          (await open({
            multiple: false,
            directory: false,
            filters: [{ name: 'markdown', extensions: SUPPORTED_FILE_EXTENSIONS }],
          }));
        return target ? load(target, bumpRecent) : false;
      } catch (error) {
        notifyError(t('file.openError', { error: String(error) }));
        return false;
      }
    });
  const restoreInitialFile = () =>
    editor.run(async () => {
      const launch = await invoke<string | null>('get_launch_file_path').catch(() => null);
      if (launch) {
        const sameFile = normalizePath(launch) === files.currentFilePath;
        if ((await load(launch, true, sameFile)) || sameFile) return;
      }
      if (files.currentFilePath) await load(files.currentFilePath, false, true);
    });
  const applyVersion = (content: string, expectedRevision: number) =>
    editor.run(async () => {
      if (closing.value) return false;
      editor.getMarkdown();
      if (expectedRevision !== revision.value || !(await checkpoint())) {
        if (expectedRevision !== revision.value) notifyError(t('file.changed'));
        return false;
      }
      editor.setMarkdown(content);
      edited(content);
      return true;
    });

  return {
    edited,
    dirty,
    closing,
    revision,
    prepareClose,
    applyVersion,
    restoreInitialFile,
    openFile,
    newFile: () => editor.run(() => load(null)),
    saveMarkdown: () => saveDocument(false),
    saveAsNewMarkdown: () => saveDocument(true),
  };
}

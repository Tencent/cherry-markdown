import { ref, toRef } from 'vue';
import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import { errorMessage } from '@/utils/errorMessage';
import { SUPPORTED_FILE_EXTENSIONS } from '@/constants/files';
import { useFileStore } from '@/store';
import { notifyError, notifyInfo, notifySuccess } from '@/utils/notifications';
import { t } from '@/i18n';
import { readUnsaved, resolveRecovery, type PendingSnapshot, type Recovery } from '@/services/unsavedDocument';
import { classifyPathError } from '@/services/fileSystem';
import { normalizePath, extractFileName } from '@/utils/normalizePath';
import {
  clearFile,
  deleteVersion,
  getLatest,
  saveLatest,
  DRAFT_KEY,
  type VersionRecord,
} from '@/services/localVersions';
import type { FileOperationResult } from '@/types/file';
import type { ClientEditor } from './useEditorAdapter';
import type { useLocalVersioning } from './useLocalVersioning';

const MILKDOWN_MAX_BYTES = 200 * 1024;

interface Options {
  editor: Pick<
    ClientEditor,
    'getMarkdown' | 'setMarkdown' | 'activeEngine' | 'switchEngine' | 'scrollPreviewToTop' | 'run'
  >;
  versions: Pick<
    ReturnType<typeof useLocalVersioning>,
    'onContentChanged' | 'flushNow' | 'savedToDisk' | 'beginDocument' | 'refreshHasVersion' | 'draftId'
  >;
}

export function useDocumentOperations({ editor, versions }: Options) {
  const files = useFileStore();
  const dirty = toRef(files, 'dirty');
  const closing = ref(false);
  const revision = ref(0);
  // 同一文档的编辑不会使排队中的保存失效，切换文档（包括新草稿）才会。
  let documentId = 0;
  let changingPath = false;

  const handleDocumentChange = (content: string, model?: string) => {
    revision.value += 1;
    if (!files.currentFilePath && !files.untitledDraft) files.startUntitledDraft();
    files.touchUntitledDraft();
    dirty.value = true;
    // 另存为结果确定前，后续编辑暂留在编辑器里，不能写进旧文件的历史。
    if (!changingPath) versions.onContentChanged(content, model);
  };

  // 编辑器事件可能仍在防抖中，离开前直接读取正文，等待写入后再次核对。
  const flushAndVerifyDocument = async (before = editor.getMarkdown()) => {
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
        ready = await flushAndVerifyDocument();
        return ready;
      } finally {
        if (!ready) closing.value = false;
      }
    });

  const saveDocument = (saveAs: boolean) => {
    const requestedId = documentId;
    return editor.run(async (): Promise<FileOperationResult> => {
      if (closing.value) return { success: false };
      if (requestedId !== documentId) {
        const error = t('file.saveTargetChanged');
        notifyError(error);
        return { success: false, error };
      }
      const previous = files.currentFilePath;
      const choosePath = saveAs || !previous;
      try {
        const path = choosePath
          ? await save({ filters: [{ name: 'Cherry Markdown', extensions: SUPPORTED_FILE_EXTENSIONS }] })
          : previous;
        if (!path) return { success: false, error: t('file.saveCancelled') };
        const target = normalizePath(path);
        const content = editor.getMarkdown();
        changingPath = target !== previous;
        let live: string;
        try {
          await writeTextFile(target, content);
          await versions.savedToDisk(previous, content);
          live = editor.getMarkdown();
        } catch (error) {
          if (changingPath) {
            const latest = editor.getMarkdown();
            if (latest !== content) versions.onContentChanged(latest);
          }
          throw error;
        } finally {
          changingPath = false;
        }
        if (target !== previous) {
          documentId += 1;
          revision.value += 1;
        }
        files.commitSavedFile(target, choosePath);
        versions.beginDocument(content);

        dirty.value = live !== content;
        if (dirty.value) versions.onContentChanged(live);
        notifySuccess(t(choosePath ? 'file.savedAs' : 'file.saved'));
        return { success: true, path: target };
      } catch (error) {
        const message = errorMessage(error, t('file.unknownError'));
        notifyError(`${t(choosePath ? 'file.saveAsFailed' : 'file.saveFailed')}: ${message}`);
        return { success: false, error: message };
      }
    });
  };

  // 右键其他文件时只导出该文件，不切换或覆盖正在编辑的文档。
  const saveFileAs = (path: string) => {
    if (path === files.currentFilePath || path === files.untitledDraft?.path) return saveDocument(true);
    return editor.run(async () => {
      if (closing.value || path === files.currentFilePath) return;
      try {
        const marked = files.recentFiles.find((file) => file.path === path)?.unsavedAt;
        const snapshot = marked === undefined ? null : await getLatest(path);
        if (marked !== undefined && snapshot?.updatedAt !== marked) {
          notifyError(t('file.changed'));
          return;
        }
        const content = snapshot?.content ?? (await readTextFile(path));
        const target = await save({
          defaultPath: extractFileName(path),
          filters: [{ name: 'Markdown', extensions: SUPPORTED_FILE_EXTENSIONS }],
        });
        if (!target) return;
        const destination = normalizePath(target);
        if (destination === files.currentFilePath || destination === path || files.unsavedPaths.has(destination)) {
          notifyError(t('file.chooseAnotherPath'));
          return;
        }
        await writeTextFile(destination, content);
        notifySuccess(t('file.savedAs'));
      } catch (error) {
        notifyError(`${t('file.saveAsFailed')}: ${errorMessage(error, t('file.unknownError'))}`);
      }
    });
  };

  const activateDocument = (target: string | null, disk: string | null, bumpRecent = true, resume?: Recovery) => {
    documentId += 1;
    revision.value += 1;
    if (target) {
      files.activateFile(target, bumpRecent);
    } else {
      files.startUntitledDraft();
    }
    versions.beginDocument(disk, resume);
    dirty.value = !target;
  };

  const replaceContent = (content: string, previous: string) => {
    try {
      editor.setMarkdown(content, true);
      return true;
    } catch (error) {
      // 编辑器可能已替换正文才在重置历史时抛错，先恢复正文再允许保存。
      try {
        editor.setMarkdown(previous, true);
      } catch {
        // 无法确认当前正文归属，切到独立草稿并使排队中的保存失效。
        activateDocument(null, null);
        notifyError(t('file.rollbackFailed'));
        return false;
      }
      throw error;
    }
  };

  const loadDocument = async (
    path: string | null,
    {
      bumpRecent = true,
      restore = false,
      pending,
    }: {
      bumpRecent?: boolean;
      restore?: boolean;
      pending?: PendingSnapshot;
    } = {},
  ): Promise<boolean> => {
    if (closing.value) return false;
    let target = path === null ? null : normalizePath(path);
    if (target && target === files.currentFilePath) return false;
    const beforeRead = editor.getMarkdown();
    let disk: string | null = null;
    try {
      if (target) disk = await readTextFile(target);
    } catch (error) {
      const failure = classifyPathError(error);
      if (restore && target && failure === 'missing') files.removeRecentFile(target);
      const message = t(`file.path.${failure}`, { name: extractFileName(target ?? '') });
      if (restore && failure === 'missing') notifyInfo(message);
      else notifyError(message);
      if (!pending) return false;
      // The original is unavailable. Recover a detached copy so Save asks for a path.
      target = null;
    }
    try {
      const recovery = await resolveRecovery(disk, pending);
      // 有路径时始终先显示磁盘正文（包括空文件），由恢复提示决定是否应用快照。
      const content = disk ?? pending?.content ?? '';
      if (editor.activeEngine.value === 'milkdown') {
        const { size } = new Blob([content]);
        if (size > MILKDOWN_MAX_BYTES) {
          if (!(await editor.switchEngine('cherry'))) return false;
          notifyInfo(t('recovery.largeFile', { size: (size / 1024).toFixed(1), threshold: MILKDOWN_MAX_BYTES / 1024 }));
        }
      }
      if (!(await flushAndVerifyDocument(beforeRead))) return false;
      if (!replaceContent(content, beforeRead)) return false;
      const detached = !!pending?.path && !target;
      activateDocument(target, disk, bumpRecent, detached ? undefined : recovery);
      if (detached) versions.onContentChanged(content);
      if (!target && pending) notifyInfo(t('recovery.resumed'));
      editor.scrollPreviewToTop();
      return true;
    } catch (error) {
      notifyError(t('file.openError', { error: errorMessage(error) }));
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
        return target ? loadDocument(target, { bumpRecent }) : false;
      } catch (error) {
        notifyError(t('file.openError', { error: String(error) }));
        return false;
      }
    });
  const restoreInitialFile = () =>
    editor.run(async () => {
      const previous = files.startupFilePath;
      files.startupFilePath = null;
      const launch = await invoke<string | null>('get_launch_file_path').catch(() => null);
      const pending = await readUnsaved(previous).catch((error) => {
        console.warn('[recovery] Failed to read the last autosave', error);
        notifyError(t('history.operationFailed', { error: String(error) }));
        return undefined;
      });
      const sameFile = !!launch && normalizePath(launch) === previous;
      if (launch) {
        const matching = pending?.path === normalizePath(launch) ? pending : undefined;
        if (await loadDocument(launch, { restore: sameFile, pending: matching })) return;
      }
      if (pending?.path === null) {
        await loadDocument(null, { pending });
        return;
      }
      if (previous && !sameFile && (await loadDocument(previous, { bumpRecent: false, restore: true, pending })))
        return;
      if (previous) files.activateFile(null);
    });
  // 与关闭和切换文档串行，避免删除完成前就放行离开操作。
  const removeHistory = (version: Pick<VersionRecord, 'id' | 'content'> | null, expectedRevision: number) =>
    editor.run(async () => {
      if (closing.value) return false;
      const content = editor.getMarkdown();
      if (expectedRevision !== revision.value) {
        notifyError(t('file.changed'));
        return false;
      }
      if (version) await deleteVersion(version.id, version.content);
      else if (files.currentFilePath) await clearFile(files.currentFilePath);
      else return false;

      if (files.currentFilePath && (!version || version.content === content)) files.markSnapshot(files.currentFilePath);
      // 删除可能移除了未保存正文的唯一副本。沿用快照队列，写入失败时仍能阻止离开。
      // 删除期间的新编辑已单独入队，不能被旧正文覆盖。
      if (dirty.value && revision.value === expectedRevision && (!version || version.content === content)) {
        versions.onContentChanged(content);
      }
      void versions.refreshHasVersion();
      return true;
    });

  const applyVersion = (
    content: string,
    expectedRevision: number,
    checkpoint?: VersionRecord['checkpoint'],
    model?: string,
  ) =>
    editor.run(async () => {
      if (closing.value) return false;
      editor.getMarkdown();
      if (expectedRevision !== revision.value || !(await flushAndVerifyDocument())) {
        if (expectedRevision !== revision.value) notifyError(t('file.changed'));
        return false;
      }
      if (checkpoint) {
        const before = editor.getMarkdown();
        if (expectedRevision !== revision.value) return false;
        try {
          await saveLatest(files.currentFilePath ?? DRAFT_KEY, before, versions.draftId, checkpoint);
        } catch {
          notifyError(t('history.saveFailed'));
          return false;
        }
        if (editor.getMarkdown() !== before || expectedRevision !== revision.value) {
          notifyError(t('file.changed'));
          return false;
        }
      }
      editor.setMarkdown(content);
      handleDocumentChange(content, model);
      return true;
    });

  return {
    handleDocumentChange,
    dirty,
    closing,
    revision,
    prepareClose,
    applyVersion,
    removeHistory,
    restoreInitialFile,
    openFile,
    newFile: () => editor.run(() => loadDocument(null)),
    saveFileAs,
    saveMarkdown: () => saveDocument(false),
    saveAsNewMarkdown: () => saveDocument(true),
  };
}

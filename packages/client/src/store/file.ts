import { defineStore } from 'pinia';
import { t } from '@/i18n';
import { normalizePath, extractFileName } from '@/utils/normalizePath';

import type { FileInfo } from '@/types/file';

interface FileState {
  // 启动时只记录待恢复的路径，编辑器载入成功前不允许直接覆盖该文件。
  startupFilePath: string | null;
  currentFilePath: string | null;
  dirty: boolean;
  recentFiles: FileInfo[];
  untitledDraft: FileInfo | null;
  sidebarCollapsed: boolean;
}

const UNTITLED_DRAFT_PATH = 'cherry://draft/untitled';

// 持久化存储键名
const STORAGE_KEYS = {
  FILE_STATE: 'cherry_markdown_file_state',
  LAST_OPENED_FILE: 'cherry_markdown_last_opened_file',
};

// 从持久化存储加载数据
const loadFromStorage = (): Partial<FileState> => {
  try {
    const savedState = localStorage.getItem(STORAGE_KEYS.FILE_STATE);
    if (savedState) {
      return JSON.parse(savedState);
    }
  } catch (error) {
    console.warn('加载文件状态失败:', error);
  }
  return {};
};

// 保存数据到持久化存储
const saveToStorage = (state: FileState) => {
  try {
    localStorage.setItem(
      STORAGE_KEYS.FILE_STATE,
      JSON.stringify({
        recentFiles: state.recentFiles,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    );

    // 单独保存最后打开的文件路径
    if (state.currentFilePath) {
      localStorage.setItem(STORAGE_KEYS.LAST_OPENED_FILE, state.currentFilePath);
    } else if (!state.untitledDraft && !state.startupFilePath) {
      localStorage.removeItem(STORAGE_KEYS.LAST_OPENED_FILE);
    }
  } catch (error) {
    console.warn('保存文件状态失败:', error);
  }
};

function recordRecent(files: FileInfo[], path: string, opened: boolean, saved: boolean) {
  const now = Date.now();
  const existing = files.find((file) => file.path === path);
  if (existing) {
    existing.lastAccessed = now;
    if (opened) existing.lastOpened = now;
    if (saved) {
      existing.lastSaved = now;
      delete existing.unsavedAt;
    }
  } else {
    files.push({
      path,
      name: extractFileName(path) || path,
      lastOpened: now,
      lastAccessed: now,
      lastSaved: saved ? now : null,
    });
  }
}

export const useFileStore = defineStore('file', {
  state: (): FileState => {
    const savedState = loadFromStorage();
    const lastOpenedFile = localStorage.getItem(STORAGE_KEYS.LAST_OPENED_FILE);

    // 1) 字段补齐 + 路径归一化
    const rawList = (savedState.recentFiles || []).map((file) => ({
      ...file,
      path: normalizePath(file.path),
      lastAccessed: file.lastAccessed ?? file.lastSaved ?? file.lastOpened ?? Date.now(),
    }));

    // 2) 合并历史脏数据：同一文件可能因之前反斜杠/正斜杠版本并存而出现重复，
    //    归一化后取每条 path 的最新一条（lastAccessed/lastSaved 取最大值），保证仅保留一条。
    const mergedMap = new Map<string, FileInfo>();
    for (const item of rawList) {
      const exist = mergedMap.get(item.path);
      if (!exist) {
        mergedMap.set(item.path, item);
      } else {
        mergedMap.set(item.path, {
          ...exist,
          ...item,
          lastOpened: Math.max(exist.lastOpened ?? 0, item.lastOpened ?? 0) || undefined,
          lastSaved: Math.max(exist.lastSaved ?? 0, item.lastSaved ?? 0) || null,
          lastAccessed: Math.max(exist.lastAccessed ?? 0, item.lastAccessed ?? 0),
        });
      }
    }
    const recentFiles = Array.from(mergedMap.values());

    return {
      currentFilePath: null,
      dirty: false,
      startupFilePath: normalizePath(lastOpenedFile || savedState.currentFilePath || '') || null,
      recentFiles,
      untitledDraft: null,
      sidebarCollapsed: savedState.sidebarCollapsed || false,
    };
  },

  getters: {
    unsavedPaths(state): Set<string> {
      const paths = new Set(state.recentFiles.filter((file) => file.unsavedAt !== undefined).map((file) => file.path));
      if (state.dirty && state.currentFilePath) paths.add(state.currentFilePath);
      if (state.untitledDraft) paths.add(state.untitledDraft.path);
      return paths;
    },
    sortedRecentFiles: (state) => {
      return state.recentFiles.slice().sort((a, b) => {
        const timeA = a.lastAccessed ?? 0;
        const timeB = b.lastAccessed ?? 0;
        return timeB - timeA;
      });
    },
  },

  actions: {
    markSnapshot(path: string, timestamp?: number) {
      const file = this.recentFiles.find((item) => item.path === path);
      if (!file || file.unsavedAt === timestamp) return;
      file.unsavedAt = timestamp;
      this.saveState();
    },

    activateFile(path: string | null, bumpRecent = true) {
      this.currentFilePath = path;
      if (path) {
        this.untitledDraft = null;
        if (bumpRecent) recordRecent(this.recentFiles, path, true, false);
      }
      this.saveState();
    },

    commitSavedFile(path: string, opened: boolean) {
      if (this.dirty && path !== this.currentFilePath) {
        const source = this.recentFiles.find((file) => file.path === this.currentFilePath);
        if (source) delete source.unsavedAt;
      }
      this.currentFilePath = path;
      this.untitledDraft = null;
      recordRecent(this.recentFiles, path, opened, true);
      this.saveState();
    },

    startUntitledDraft() {
      const now = Date.now();
      this.currentFilePath = null;
      this.untitledDraft = {
        path: UNTITLED_DRAFT_PATH,
        name: t('file.untitled'),
        lastAccessed: now,
        lastOpened: now,
        lastSaved: null,
        isDraft: true,
      };
    },

    touchUntitledDraft() {
      if (!this.untitledDraft) return;
      this.untitledDraft.lastAccessed = Date.now();
    },

    removeRecentFile(filePath: string) {
      const normalized = normalizePath(filePath);
      this.recentFiles = this.recentFiles.filter((file) => file.path !== normalized);
      this.saveState();
    },

    toggleSidebar() {
      this.sidebarCollapsed = !this.sidebarCollapsed;
      this.saveState();
    },

    // 保存状态到持久化存储
    saveState() {
      saveToStorage(this.$state);
    },
  },
});

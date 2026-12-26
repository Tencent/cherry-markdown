import { defineStore } from 'pinia';
import { t } from '../../i18n';
import { normalizePath } from '../../utils/normalizePath';

import type { FileInfo } from '../../components/types';

type RecentFile = FileInfo;

interface FileState {
  // 启动时只记录待恢复的路径，编辑器载入成功前不允许直接覆盖该文件。
  startupFilePath: string | null;
  currentFilePath: string | null;
  recentFiles: RecentFile[];
  untitledDraft: RecentFile | null;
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
    const mergedMap = new Map<string, RecentFile>();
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
      startupFilePath: normalizePath(lastOpenedFile || savedState.currentFilePath || '') || null,
      recentFiles,
      untitledDraft: null,
      sidebarCollapsed: savedState.sidebarCollapsed || false,
    };
  },

  getters: {
    sortedRecentFiles: (state) => {
      return state.recentFiles.slice().sort((a, b) => {
        const timeA = a.lastAccessed ?? 0;
        const timeB = b.lastAccessed ?? 0;
        return timeB - timeA;
      });
    },
  },

  actions: {
    setCurrentFilePath(filePath: string | null) {
      this.currentFilePath = filePath ? normalizePath(filePath) : filePath;
      if (this.currentFilePath) {
        this.untitledDraft = null;
      }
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
        type: 'draft',
        isDraft: true,
        unsaved: true,
      };
    },

    touchUntitledDraft() {
      if (!this.untitledDraft) return;
      this.untitledDraft.lastAccessed = Date.now();
      this.untitledDraft.unsaved = true;
    },

    addRecentFile(filePath: string) {
      const normalized = normalizePath(filePath);
      const fileName = normalized.split('/').pop() || normalized;
      const now = Date.now();

      // 检查是否已存在（基于归一化后的 path）
      const existingIndex = this.recentFiles.findIndex((file) => file.path === normalized);

      if (existingIndex >= 0) {
        // 更新访问时间
        this.recentFiles[existingIndex].lastOpened = now;
        this.recentFiles[existingIndex].lastAccessed = now;
      } else {
        // 添加新文件
        this.recentFiles.push({
          path: normalized,
          name: fileName,
          lastOpened: now,
          lastAccessed: now,
          lastSaved: null,
        });
      }

      this.saveState();
    },

    markSaved(filePath: string) {
      const normalized = normalizePath(filePath);
      const existingIndex = this.recentFiles.findIndex((file) => file.path === normalized);
      if (existingIndex >= 0) {
        const now = Date.now();
        this.recentFiles[existingIndex].lastSaved = now;
        this.recentFiles[existingIndex].lastAccessed = now;
      } else {
        // 兜底：若该文件还未在最近列表中（理论上不应发生），补一条记录，
        // 避免“保存了却没有任何记录”的情况。
        const fileName = normalized.split('/').pop() || normalized;
        const now = Date.now();
        this.recentFiles.push({
          path: normalized,
          name: fileName,
          lastOpened: now,
          lastAccessed: now,
          lastSaved: now,
        });
      }
      this.saveState();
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

// 文件相关类型定义
export interface FileInfo {
  path: string;
  name: string;
  lastAccessed: number;
  lastOpened?: number;
  lastSaved?: number | null;
  isDraft?: boolean;
  unsavedAt?: number;
}

// 文件操作结果类型
export interface FileOperationResult<T = unknown> {
  success: boolean;
  error?: string;
  data?: T;
  path?: string;
}

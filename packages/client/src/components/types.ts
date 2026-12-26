// 文件相关类型定义
export interface FileInfo {
  path: string;
  name: string;
  lastAccessed: number;
  lastOpened?: number;
  lastSaved?: number | null;
  size?: number;
  type?: string;
  isDraft?: boolean;
  unsaved?: boolean;
}

// 目录节点类型定义
export interface DirectoryNode {
  path: string;
  name: string;
  type: 'file' | 'directory';
  hidden?: boolean;
  expanded?: boolean;
  loading?: boolean;
  children?: DirectoryNode[];
  lastModified?: number;
  size?: number;
}

// 右键菜单状态类型
export interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  file: FileInfo | null;
}

// 文件操作结果类型
export interface FileOperationResult<T = unknown> {
  success: boolean;
  error?: string;
  data?: T;
  path?: string;
}

// 工具函数返回类型
export type PathFailure = 'missing' | 'denied' | 'unavailable';
export interface DirectoryStructureResult<T = DirectoryNode[]> {
  failure?: PathFailure;
  success: boolean;
  error?: string;
  data?: T;
}

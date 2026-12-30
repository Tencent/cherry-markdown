export type EntryType = 'file' | 'directory';

// 目录节点类型定义
export interface DirectoryNode {
  path: string;
  name: string;
  type: EntryType;
  hidden?: boolean;
  expanded?: boolean;
  loading?: boolean;
  children?: DirectoryNode[];
}

export type PathFailure = 'missing' | 'denied' | 'unavailable';
export interface DirectoryStructureResult<T = DirectoryNode[]> {
  failure?: PathFailure;
  success: boolean;
  error?: string;
  data?: T;
}

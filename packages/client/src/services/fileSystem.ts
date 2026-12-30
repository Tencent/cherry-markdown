import { invoke } from '@tauri-apps/api/core';
import { mkdir, readDir, writeTextFile } from '@tauri-apps/plugin-fs';
import { open } from '@tauri-apps/plugin-dialog';
import { errorMessage } from '@/utils/errorMessage';
import { SUPPORTED_FILE_EXTENSIONS } from '@/constants/files';
import { t } from '@/i18n';
import { normalizePath } from '@/utils/normalizePath';
import type { DirectoryNode, DirectoryStructureResult, EntryType, PathFailure } from '@/types/directory';
import type { FileOperationResult } from '@/types/file';

/**
 * The path separator used to join paths.
 *
 * - On Windows we use `/` because all paths are normalized to forward slashes
 *   (the Windows kernel accepts both `/` and `\`, but Tauri's fs scope glob
 *   matching only works reliably with a single, consistent separator).
 * - On POSIX (Linux / macOS) we use `/` because it is the only legal path
 *   separator on these systems.
 */
const PATH_SEPARATOR = '/';

/**
 * Join a base directory with a child name using the platform-aware separator.
 *
 * - The base path is normalized first (only effective on Windows).
 * - Trailing separators on `base` are trimmed before concatenation.
 * - On POSIX, `name` is preserved as-is so that legal backslashes in file names
 *   are not corrupted.
 */
const joinPath = (base: string, name: string): string => {
  const normalizedBase = normalizePath(base);
  // Strip trailing path separators. On Windows the base has been normalized so
  // only `/` can appear; on POSIX only `/` is a separator, so this regex is
  // safe on both platforms.
  const trimmed = normalizedBase.replace(/\/+$/, '');
  if (!trimmed) {
    // base was just "/" (POSIX root) or empty after trimming — keep the root.
    return `${PATH_SEPARATOR}${name}`;
  }
  return `${trimmed}${PATH_SEPARATOR}${name}`;
};

// Tauri fs 在不同系统上可能返回错误码、Error 或带操作系统错误码的字符串。
export function classifyPathError(error: unknown): PathFailure {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  const message = String(error).split('with error:').pop() ?? '';
  if (
    code === 'ENOENT' ||
    /\bENOENT\b|no such file or directory|os error 2\)|cannot find the (file|path) specified/i.test(message)
  )
    return 'missing';
  if (
    code === 'EACCES' ||
    code === 'EPERM' ||
    /permission denied|access is denied|operation not permitted|forbidden path|not allowed|os error 13\)/i.test(message)
  )
    return 'denied';
  return 'unavailable';
}

// 检查文件扩展名是否支持
const isSupportedFile = (fileName: string): boolean => {
  const fileExtension = fileName.split('.').pop()?.toLowerCase();
  return SUPPORTED_FILE_EXTENSIONS.includes(fileExtension || '');
};

const getHiddenFlags = async (paths: string[]): Promise<boolean[]> => {
  if (!paths.length) return [];

  try {
    return await invoke<boolean[]>('check_hidden_attrs', { paths });
  } catch (error) {
    console.warn('读取文件隐藏属性失败:', error);
    return paths.map(() => false);
  }
};

// 仅扫描当前层，子目录由资源管理器展开时加载。
export const loadDirectoryStructure = async (dirPath: string): Promise<DirectoryStructureResult> => {
  const normalizedDir = normalizePath(dirPath);

  try {
    const entries = await readDir(normalizedDir);
    const fullPaths = entries.map((entry) => joinPath(normalizedDir, entry.name || ''));
    const hiddenFlags = await getHiddenFlags(fullPaths);

    const children: DirectoryNode[] = [];

    for (const [index, entry] of entries.entries()) {
      const fullPath = fullPaths[index];
      const hidden = hiddenFlags[index] ?? false;

      if (entry.isDirectory) {
        const node: DirectoryNode = {
          path: fullPath,
          name: entry.name || '',
          type: 'directory',
          hidden,
        };
        children.push(node);
      } else {
        if (isSupportedFile(entry.name || '')) {
          children.push({
            path: fullPath,
            name: entry.name || '',
            type: 'file',
            hidden,
          });
        }
      }
    }

    // 按类型和名称排序
    children.sort((a, b) => {
      if (a.type === b.type) {
        return a.name.localeCompare(b.name);
      }
      return a.type === 'directory' ? -1 : 1;
    });

    return { success: true, data: children };
  } catch (error) {
    return {
      failure: classifyPathError(error),
      success: false,
      error: t('file.treeError', { error: errorMessage(error) }),
    };
  }
};

export async function createEntry(parent: string, input: string, type: EntryType): Promise<string> {
  const name = input.trim();
  if (!parent || !name || name === '.' || name === '..' || /[\\/\0]/.test(name)) {
    throw new Error(t('sidebar.invalidName'));
  }
  const needsExtension = type === 'file' && (!name.includes('.') || !isSupportedFile(name));
  const path = joinPath(parent, needsExtension ? name + '.md' : name);
  try {
    if (type === 'file') {
      await writeTextFile(path, '', { createNew: true });
    } else {
      await mkdir(path, { recursive: false });
    }
  } catch (error) {
    if (/EEXIST|already exists|os error (17|80|183)\)/i.test(String(error))) {
      throw new Error(t('sidebar.entryExists'));
    }
    throw error;
  }
  return path;
}

// 打开目录
export const openDirectoryDialog = async (): Promise<FileOperationResult<string>> => {
  try {
    const selected = await open({
      directory: true,
      multiple: false,
    });

    if (!selected) {
      return { success: false, error: t('file.cancelled') };
    }

    const rawDirPath = Array.isArray(selected) ? selected[0] : selected;
    const dirPath = normalizePath(rawDirPath);
    return { success: true, data: dirPath };
  } catch (error) {
    console.error('打开目录失败:', error);
    return {
      success: false,
      error: t('file.folderError', { error: errorMessage(error) }),
    };
  }
};

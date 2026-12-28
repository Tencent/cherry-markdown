/**
 * Detect whether the current runtime is on Windows.
 * On Linux / macOS the backslash `\` is a legal character in file names,
 * so we MUST NOT convert it. We only do the conversion on Windows.
 */
const isWindowsPlatform = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const navigatorWithUAData = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const platform = (
    navigatorWithUAData.userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    ''
  ).toLowerCase();
  return platform.includes('win');
};

const IS_WINDOWS = isWindowsPlatform();

/**
 * Normalize a filesystem path.
 *
 * - On Windows: unify all path separators to forward slashes, because the Tauri 2
 *   `fs` plugin scope glob matching fails on mixed-slash paths
 *   (e.g. "D:\foo\bar/baz.txt"). Forward slashes are also accepted by the
 *   Windows kernel, so this is safe.
 * - On Linux / macOS: keep the path untouched, because `\` is a valid character
 *   in file names on POSIX systems and must NOT be replaced.
 */
export const normalizePath = (p: string): string => {
  if (!p) return p;
  if (!IS_WINDOWS) return p;
  return p.replace(/\\/g, '/');
};

// 从文件路径中提取文件名
export const extractFileName = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

// 窗口标题、状态栏和导出名称也接收未归一化的 Windows 路径。
export const nativeFileName = (path: string): string => path.split(/[\\/]/).pop() ?? '';

import { save } from '@tauri-apps/plugin-dialog';
import { nativeFileName } from '../../utils/normalizePath';
import { useFileStore } from '../../store';

export type ExportType = 'pdf' | 'screenShot' | 'markdown' | 'html' | 'word';

export interface CherryLikePreviewer {
  options: { previewerCache: { html: string } };
  lazyLoadImg: { changeDataSrc2Src(html: string): string };
  isPreviewerHidden(): boolean;
  getDomContainer(): HTMLElement;
  refresh(html: string): void;
  getValue(): string;
}

export interface CherryLikeInstance {
  previewer: CherryLikePreviewer;
  getMarkdown(): string;
  getFirstLineText?(fallback?: string): string;
}

/** 文件名清洗：去掉 Windows/Unix 非法字符、限制长度、去首尾空白 */
const sanitizeFileName = (raw: string): string => {
  const trimmed = raw.trim().replace(/[\\/:*?"<>|]/g, '_');
  return trimmed.slice(0, 80);
};

/** 从完整路径中提取不含扩展名的 basename，例如 `D:/foo/bar.md` → `bar` */
const basenameWithoutExt = (fullPath: string): string => {
  const base = nativeFileName(fullPath);
  // 只剥离最后一个 `.` 之后的扩展名，且必须存在名字部分（避免 `.gitignore` 变成空串）
  const dotIndex = base.lastIndexOf('.');
  if (dotIndex > 0) return base.slice(0, dotIndex);
  return base;
};

/**
 * 推断默认导出文件名，按优先级：
 * 1. 当前已打开文件的 basename（去掉扩展名）—— 最贴合用户预期
 * 2. Cherry 提供的 getFirstLineText（若可用）
 * 3. Markdown 首行去掉 `#` 后的内容
 * 4. 兜底 `cherry-export`
 */
export const inferFileName = (cherry: Pick<CherryLikeInstance, 'getMarkdown' | 'getFirstLineText'>): string => {
  // 1) 已打开文件：直接用文件名
  try {
    const fileStore = useFileStore();
    const currentPath = fileStore.currentFilePath;
    if (currentPath) {
      const name = sanitizeFileName(basenameWithoutExt(currentPath));
      if (name) return name;
    }
  } catch {
    // pinia 未初始化或非 vue 上下文，忽略并回退到首行内容
  }

  // 2) Cherry 首行 API
  try {
    if (typeof cherry.getFirstLineText === 'function') {
      const name = sanitizeFileName(cherry.getFirstLineText('') || '');
      if (name) return name;
    }
  } catch {
    // ignore
  }

  // 3) Markdown 首行（去掉标题符号）
  const md = cherry.getMarkdown?.() ?? '';
  const firstLine = md.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  const cleaned = sanitizeFileName(firstLine.replace(/^#+\s*/, ''));
  if (cleaned) return cleaned;

  // 4) 兜底
  return 'cherry-export';
};

/**
 * 与主包 hooks/Export.js 一致的预处理：
 * 关闭时用缓存 HTML，否则取当前预览 DOM，并把 data-src 还原为 src，
 * 最后刷新一次预览，避免懒加载图片被导出为占位图。
 */
export const preparePreviewer = (previewer: CherryLikePreviewer): void => {
  let html = previewer.isPreviewerHidden()
    ? previewer.options.previewerCache.html
    : previewer.getDomContainer().innerHTML;
  html = previewer.lazyLoadImg.changeDataSrc2Src(html);
  previewer.refresh(html);
};

export const askSavePath = async (fileName: string, ext: string, description: string): Promise<string | null> => {
  const path = await save({
    defaultPath: `${fileName}.${ext}`,
    filters: [{ name: description, extensions: [ext] }],
  });
  return path ?? null;
};

/** 截图和打印只修改预览副本，保留编辑器的显示状态。 */
export function clonePreview(preview: HTMLElement) {
  const clone = preview.cloneNode(true) as HTMLElement;
  clone.classList.remove('cherry-previewer--hidden', 'cherry-previewer--full');
  clone.querySelectorAll('.cherry-code-unExpand').forEach((block) => {
    block.classList.replace('cherry-code-unExpand', 'cherry-code-expand');
  });
  clone.style.setProperty('display', 'block', 'important');
  clone.style.setProperty('visibility', 'visible', 'important');
  return clone;
}

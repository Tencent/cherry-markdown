export type UILocale = 'zh_CN' | 'en_US';

export const UI_PREFERENCES_STORAGE_KEY = 'cherry_markdown_ui_preferences';

export const isUILocale = (value: unknown): value is UILocale => value === 'zh_CN' || value === 'en_US';

export type EditorMode = 'edit&preview' | 'editOnly' | 'previewOnly';
export type WidthMode = 'fixed' | 'auto';
export type EditorEngine = 'cherry' | 'milkdown';

export interface PreferencesState {
  locale: UILocale;
  focusMode: boolean;
  widthMode: WidthMode;
  /** 专注模式 - 固定宽度模式下的正文最大宽度（px），仅在 widthMode === 'fixed' 时生效 */
  fixedWidthValue: number;
  /** 编辑区与预览区的正文字号（px） */
  contentFontSize: number;
  snapshotDelayMs: number;
  /** Explorer: whether hidden files and directories are visible. */
  explorerShowHiddenItems: boolean;
  editorMode: EditorMode;
  toolbarVisible: boolean;
  engine: EditorEngine;
}

export type DisplaySettings = Pick<
  PreferencesState,
  'locale' | 'widthMode' | 'fixedWidthValue' | 'contentFontSize' | 'explorerShowHiddenItems'
>;

export type PreferencesStoreState = PreferencesState & { preview: DisplaySettings | null };

type StoredPreferences = Partial<PreferencesState> & {
  snapshotDelay?: number;
  beforeFocus?: { mode?: unknown; toolbar?: unknown };
};

export function readPreferences(): StoredPreferences {
  const raw = localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
  return raw ? (JSON.parse(raw) ?? {}) : {};
}

// 仅设置弹窗确认时合并预览，编辑器独立保存不能把预览一起写入。
export function serializePreferences(
  { preview: _preview, ...state }: PreferencesStoreState,
  display?: DisplaySettings,
): string {
  return JSON.stringify({ ...state, ...display });
}

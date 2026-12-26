import { defineStore } from 'pinia';
import { UI_PREFERENCES_STORAGE_KEY, getUILocale, isUILocale, type UILocale } from '../../i18n';

export type EditorMode = 'edit&preview' | 'editOnly' | 'previewOnly';
export type WidthMode = 'fixed' | 'auto';
export type EditorEngine = 'cherry' | 'milkdown';

interface PreferencesState {
  locale: UILocale;
  focusMode: boolean;
  beforeFocus: { mode: EditorMode; toolbar: boolean } | null;
  widthMode: WidthMode;
  /** 专注模式 - 固定宽度模式下的正文最大宽度（px），仅在 widthMode === 'fixed' 时生效 */
  fixedWidthValue: number;
  /** 编辑区与预览区的正文字号（px） */
  contentFontSize: number;
  /** Explorer: whether hidden files and directories are visible. */
  explorerShowHiddenItems: boolean;
  editorMode: EditorMode;
  toolbarVisible: boolean;
  engine: EditorEngine;
}

type DisplaySettings = Pick<
  PreferencesState,
  'locale' | 'widthMode' | 'fixedWidthValue' | 'contentFontSize' | 'explorerShowHiddenItems'
>;

const STORAGE_KEY = UI_PREFERENCES_STORAGE_KEY;

/** 固定宽度允许的范围（px），避免用户填入极端值导致布局崩坏 */
export const FIXED_WIDTH_MIN = 400;
export const FIXED_WIDTH_MAX = 1600;
export const FIXED_WIDTH_DEFAULT = 800;

/** 正文字号允许的范围（px） */
export const CONTENT_FONT_SIZE_MIN = 12;
export const CONTENT_FONT_SIZE_MAX = 28;
export const CONTENT_FONT_SIZE_DEFAULT = 16;

const DEFAULT_STATE: PreferencesState = {
  locale: getUILocale(),
  focusMode: false,
  beforeFocus: null,
  widthMode: 'fixed',
  fixedWidthValue: FIXED_WIDTH_DEFAULT,
  contentFontSize: CONTENT_FONT_SIZE_DEFAULT,
  explorerShowHiddenItems: true,
  editorMode: 'edit&preview',
  toolbarVisible: true,
  engine: 'cherry',
};

const isEditorMode = (v: unknown): v is EditorMode => v === 'edit&preview' || v === 'editOnly' || v === 'previewOnly';

const isWidthMode = (v: unknown): v is WidthMode => v === 'fixed' || v === 'auto';

const isEditorEngine = (v: unknown): v is EditorEngine => v === 'cherry' || v === 'milkdown';

const clampFixedWidth = (v: unknown): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : FIXED_WIDTH_DEFAULT;
  return Math.min(FIXED_WIDTH_MAX, Math.max(FIXED_WIDTH_MIN, Math.round(n)));
};

const clampContentFontSize = (v: unknown): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : CONTENT_FONT_SIZE_DEFAULT;
  return Math.min(CONTENT_FONT_SIZE_MAX, Math.max(CONTENT_FONT_SIZE_MIN, Math.round(n)));
};

const loadFromStorage = (): PreferencesState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<PreferencesState>;
    const locale = isUILocale(parsed.locale) ? parsed.locale : DEFAULT_STATE.locale;
    return {
      locale,
      focusMode: typeof parsed.focusMode === 'boolean' ? parsed.focusMode : DEFAULT_STATE.focusMode,
      beforeFocus:
        parsed.focusMode === true &&
        parsed.beforeFocus &&
        isEditorMode(parsed.beforeFocus.mode) &&
        typeof parsed.beforeFocus.toolbar === 'boolean'
          ? parsed.beforeFocus
          : null,
      widthMode: isWidthMode(parsed.widthMode) ? parsed.widthMode : DEFAULT_STATE.widthMode,
      fixedWidthValue: clampFixedWidth(parsed.fixedWidthValue),
      contentFontSize: clampContentFontSize(parsed.contentFontSize),
      explorerShowHiddenItems:
        typeof parsed.explorerShowHiddenItems === 'boolean'
          ? parsed.explorerShowHiddenItems
          : DEFAULT_STATE.explorerShowHiddenItems,
      editorMode: isEditorMode(parsed.editorMode) ? parsed.editorMode : DEFAULT_STATE.editorMode,
      toolbarVisible: typeof parsed.toolbarVisible === 'boolean' ? parsed.toolbarVisible : DEFAULT_STATE.toolbarVisible,
      engine: isEditorEngine(parsed.engine) ? parsed.engine : DEFAULT_STATE.engine,
    };
  } catch (error) {
    console.warn('加载 UI 偏好失败:', error);
    return { ...DEFAULT_STATE };
  }
};

// 编辑器模式等偏好可以独立保存，不能把弹窗的预览一起写入。
type PreferencesStoreState = PreferencesState & { preview: DisplaySettings | null };
const saveToStorage = ({ preview: _preview, ...state }: PreferencesStoreState): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('保存 UI 偏好失败:', error);
  }
};

export const usePreferencesStore = defineStore('preferences', {
  state: (): PreferencesStoreState => ({ ...loadFromStorage(), preview: null }),
  getters: {
    display(state): DisplaySettings {
      const source = state.preview ?? state;
      return {
        locale: source.locale,
        widthMode: source.widthMode,
        fixedWidthValue: clampFixedWidth(source.fixedWidthValue),
        contentFontSize: clampContentFontSize(source.contentFontSize),
        explorerShowHiddenItems: source.explorerShowHiddenItems,
      };
    },
  },
  actions: {
    savePreview() {
      if (!this.preview) return;
      this.$patch(this.display);
      saveToStorage(this.$state);
    },
    setFocusMode(value: boolean) {
      if (value === this.focusMode) return;
      if (value) {
        this.beforeFocus = { mode: this.editorMode, toolbar: this.toolbarVisible };
      } else if (this.beforeFocus) {
        this.editorMode = this.beforeFocus.mode;
        this.toolbarVisible = this.beforeFocus.toolbar;
        this.beforeFocus = null;
      }
      this.focusMode = value;
      saveToStorage(this.$state);
    },
    setWidthMode(mode: WidthMode) {
      this.widthMode = mode;
      saveToStorage(this.$state);
    },
    setEditorMode(mode: EditorMode) {
      this.editorMode = mode;
      saveToStorage(this.$state);
    },
    setToolbarVisible(value: boolean) {
      this.toolbarVisible = value;
      saveToStorage(this.$state);
    },
    setEngine(engine: EditorEngine) {
      this.engine = engine;
      saveToStorage(this.$state);
    },
  },
});

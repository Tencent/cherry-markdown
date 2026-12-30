import { DEFAULT_SNAPSHOT_DELAY } from '@/services/snapshotQueue';
import { defineStore } from 'pinia';
import { getUILocale } from '@/i18n';
import {
  UI_PREFERENCES_STORAGE_KEY,
  isUILocale,
  readPreferences,
  serializePreferences,
  type PreferencesState,
  type PreferencesStoreState,
  type EditorMode,
  type WidthMode,
  type EditorEngine,
  type DisplaySettings,
} from './preferenceStorage';
export type { EditorMode, WidthMode, EditorEngine } from './preferenceStorage';

/** 固定宽度允许的范围（px），避免用户填入极端值导致布局崩坏 */
export const FIXED_WIDTH_MIN = 400;
export const FIXED_WIDTH_MAX = 1600;
export const FIXED_WIDTH_DEFAULT = 960;
export const FOCUS_WIDTHS = [760, FIXED_WIDTH_DEFAULT, 1200] as const;

/** 正文字号允许的范围（px） */
export const CONTENT_FONT_SIZE_MIN = 12;
export const CONTENT_FONT_SIZE_MAX = 28;
export const CONTENT_FONT_SIZE_DEFAULT = 16;

export const SNAPSHOT_DELAYS = [300, 500, DEFAULT_SNAPSHOT_DELAY, 2000, 5000, 10000] as const;
const snapshotDelay = (value: unknown) => SNAPSHOT_DELAYS.find((ms) => ms === value) ?? DEFAULT_SNAPSHOT_DELAY;

const DEFAULT_STATE: PreferencesState = {
  locale: getUILocale(),
  focusMode: false,
  widthMode: 'fixed',
  fixedWidthValue: FIXED_WIDTH_DEFAULT,
  contentFontSize: CONTENT_FONT_SIZE_DEFAULT,
  snapshotDelayMs: DEFAULT_SNAPSHOT_DELAY,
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
    const parsed = readPreferences();
    // 旧版专注会强制切到源码并覆盖工具栏偏好，读取时还原原有布局。
    const legacy = parsed.focusMode === true ? parsed.beforeFocus : null;
    const mode = parsed.editorMode === 'editOnly' && isEditorMode(legacy?.mode) ? legacy.mode : parsed.editorMode;
    const toolbar = typeof legacy?.toolbar === 'boolean' ? legacy.toolbar : parsed.toolbarVisible;
    const locale = isUILocale(parsed.locale) ? parsed.locale : DEFAULT_STATE.locale;
    return {
      locale,
      focusMode: typeof parsed.focusMode === 'boolean' ? parsed.focusMode : DEFAULT_STATE.focusMode,
      widthMode: isWidthMode(parsed.widthMode) ? parsed.widthMode : DEFAULT_STATE.widthMode,
      fixedWidthValue: clampFixedWidth(parsed.fixedWidthValue),
      contentFontSize: clampContentFontSize(parsed.contentFontSize),
      // 旧版会在保存其他偏好时一并写入默认的 300 ms。
      snapshotDelayMs: snapshotDelay(
        parsed.snapshotDelayMs ?? (parsed.snapshotDelay === 300 ? undefined : parsed.snapshotDelay),
      ),
      explorerShowHiddenItems:
        typeof parsed.explorerShowHiddenItems === 'boolean'
          ? parsed.explorerShowHiddenItems
          : DEFAULT_STATE.explorerShowHiddenItems,
      editorMode: isEditorMode(mode) ? mode : DEFAULT_STATE.editorMode,
      toolbarVisible: typeof toolbar === 'boolean' ? toolbar : DEFAULT_STATE.toolbarVisible,
      engine: isEditorEngine(parsed.engine) ? parsed.engine : DEFAULT_STATE.engine,
    };
  } catch (error) {
    console.warn('加载 UI 偏好失败:', error);
    return { ...DEFAULT_STATE };
  }
};

const saveToStorage = (state: PreferencesStoreState): void => {
  try {
    localStorage.setItem(UI_PREFERENCES_STORAGE_KEY, serializePreferences(state));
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
    setSnapshotDelay(value: number) {
      this.snapshotDelayMs = snapshotDelay(value);
      saveToStorage(this.$state);
    },
    setFocusMode(value: boolean) {
      if (value === this.focusMode) return;
      this.focusMode = value;
      saveToStorage(this.$state);
    },
    setFocusWidth(width: number | 'auto') {
      this.widthMode = width === 'auto' ? 'auto' : 'fixed';
      if (width !== 'auto') this.fixedWidthValue = clampFixedWidth(width);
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

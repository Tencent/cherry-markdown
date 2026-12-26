import { shallowRef, watch } from 'vue';
import { applyCherryLocale, cherryInstance } from '../CherryMarkdown';
import { currentLocale } from '../../i18n';
import type { CherryEditorInstance } from '../editorTypes';
import { useImageLightbox, setCurrentLightbox, getCurrentLightbox } from './useImageLightbox';
import { usePreferencesStore, type EditorMode } from '../../store';

interface UseCherryEditorOptions {
  onContentChanged: () => void;
}

/**
 * Cherry 内置主题短名。与 CherryMarkdown.ts 的 themeSettings.themeList 保持一致。
 * `changeMainTheme` 事件的载荷就是这几个值之一。
 */
const CHERRY_THEMES = ['default', 'dark', 'green', 'red', 'violet', 'blue'] as const;
type CherryThemeName = (typeof CHERRY_THEMES)[number];

const DEFAULT_THEME: CherryThemeName = 'violet';
const CHERRY_THEME_STORAGE_KEY = 'cherry-theme';
const CHERRY_THEME_DATA_ATTR = 'cherry-theme';

const isCherryTheme = (value: unknown): value is CherryThemeName =>
  typeof value === 'string' && (CHERRY_THEMES as readonly string[]).includes(value);

/**
 * 把 cherry 主题短名同步到 <body data-cherry-theme="...">，用于驱动状态栏等外围区域的
 * CSS 变量覆盖（见 status-bar.css）。传入非法值时回落到默认主题。
 */
const applyCherryTheme = (theme: string): void => {
  const name = isCherryTheme(theme) ? theme : DEFAULT_THEME;
  document.body.setAttribute(`data-${CHERRY_THEME_DATA_ATTR}`, name);
  document.documentElement.setAttribute('theme-mode', name === 'dark' ? 'dark' : 'light');
};

/**
 * 读取 cherry 上次持久化的主题名。cherry 内部用 `${nameSpace}-theme` 作为 key，
 * 当前 nameSpace 为 'cherry'（见 CherryMarkdown.ts）。
 */
const readPersistedCherryTheme = (): CherryThemeName => {
  try {
    const raw = localStorage.getItem(CHERRY_THEME_STORAGE_KEY);
    if (raw && isCherryTheme(raw)) {
      return raw;
    }
  } catch {
    // 忽略隐私模式等 localStorage 不可用的情况
  }
  return DEFAULT_THEME;
};

export function useCherryEditor({ onContentChanged }: UseCherryEditorOptions) {
  applyCherryTheme(readPersistedCherryTheme());
  const instance = shallowRef<CherryEditorInstance | null>(null);
  const preferences = usePreferencesStore();
  const getEditor = () => {
    if (!instance.value) throw new Error('Cherry is not mounted');
    return instance.value;
  };

  watch(currentLocale, () => {
    if (instance.value) applyCherryLocale(instance.value);
  });

  const syncMode = () => {
    const status = instance.value?.status;
    if (!status) return;
    let mode: EditorMode = 'edit&preview';
    if (status.editor === 'hide') mode = 'previewOnly';
    else if (status.previewer === 'hide') mode = 'editOnly';
    if (mode !== preferences.editorMode) preferences.setEditorMode(mode);
  };

  const mount = (content: string) => {
    const editor = cherryInstance() as unknown as CherryEditorInstance;
    instance.value = editor;
    editor.on('afterChange', () => {
      if (instance.value !== editor) return;
      getCurrentLightbox()?.refresh();
      onContentChanged();
    });
    editor.on('changeMainTheme', applyCherryTheme);
    editor.on('toolbarShow', () => preferences.setToolbarVisible(true));
    editor.on('toolbarHide', () => preferences.setToolbarVisible(false));
    for (const event of ['editorOpen', 'editorClose', 'previewerOpen', 'previewerClose'] as const) {
      editor.on(event, syncMode);
    }
    if (editor.wrapperDom?.classList.contains('cherry--no-toolbar') === preferences.toolbarVisible) {
      toggleToolbar();
    }
    if (content !== editor.getMarkdown()) {
      editor.setMarkdown(content);
      editor.clearUndoRedo?.();
    }
    setCurrentLightbox(useImageLightbox(editor));
  };

  const toggleToolbar = () => {
    const toggle = getEditor().toolbar.toolbarHandlers.settings;
    if (typeof toggle === 'function') toggle('toggleToolbar');
  };

  const destroy = () => {
    const editor = instance.value;
    instance.value = null;
    getCurrentLightbox()?.destroy();
    setCurrentLightbox(null);
    editor?.destroy();
  };

  return {
    instance,
    mount,
    destroy,
    toggleToolbar,
    getMarkdown: () => getEditor().getMarkdown(),
    setMarkdown: (content: string, resetHistory = false) => {
      const editor = getEditor();
      editor.setMarkdown(content);
      if (resetHistory) editor.clearUndoRedo?.();
    },
    scrollPreviewToTop: () => getEditor().previewer.scrollToTop(0, 'instant'),
  };
}

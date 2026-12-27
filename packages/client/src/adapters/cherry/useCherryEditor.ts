import { attachOutline } from './useOutline';
import { applyTheme, currentTheme, isTheme } from '../../services/theme';
import { shallowRef, watch } from 'vue';
import { applyCherryLocale, createCherry } from './config';
import { currentLocale } from '../../i18n';
import type { CherryEditorInstance } from '../editorTypes';
import { useImageLightbox } from './useImageLightbox';
import { usePreferencesStore, type EditorMode } from '../../store';

interface UseCherryEditorOptions {
  onContentChanged: () => void;
}

export function useCherryEditor({ onContentChanged }: UseCherryEditorOptions) {
  const instance = shallowRef<CherryEditorInstance | null>(null);
  const preferences = usePreferencesStore();
  const getEditor = () => {
    if (!instance.value) throw new Error('Cherry is not mounted');
    return instance.value;
  };

  let lightbox: ReturnType<typeof useImageLightbox> = null;
  let detachOutline: (() => void) | undefined;
  watch(currentLocale, () => {
    const editor = instance.value;
    if (!editor) return;
    // Cherry.setLocale 会重新创建工具栏和目录节点。
    detachOutline?.();
    applyCherryLocale(editor);
    detachOutline = attachOutline(editor.wrapperDom);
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
    const editor = createCherry(preferences.editorMode, (image) => lightbox?.open(image) ?? false);
    instance.value = editor;
    detachOutline = attachOutline(editor.wrapperDom);
    editor.on('afterChange', () => {
      if (instance.value !== editor) return;
      lightbox?.refresh();
      onContentChanged();
    });
    editor.on('changeMainTheme', (name) => {
      if (instance.value === editor && isTheme(name) && name !== currentTheme.value) applyTheme(name);
    });
    if (!editor.wrapperDom?.classList.contains(`theme__${currentTheme.value}`)) {
      editor.setTheme(currentTheme.value);
    }
    // 预览模式会自动隐藏工具栏，不能把这种临时状态写成用户偏好。
    const syncToolbar = (visible: boolean) => {
      if (!preferences.focusMode && editor.status?.editor !== 'hide' && preferences.toolbarVisible !== visible) {
        preferences.setToolbarVisible(visible);
      }
    };
    editor.on('toolbarShow', () => syncToolbar(true));
    editor.on('toolbarHide', () => syncToolbar(false));
    for (const event of ['editorOpen', 'editorClose', 'previewerOpen', 'previewerClose'] as const) {
      editor.on(event, syncMode);
    }
    if (
      preferences.editorMode !== 'previewOnly' &&
      editor.wrapperDom?.classList.contains('cherry--no-toolbar') === preferences.toolbarVisible
    ) {
      toggleToolbar();
    }
    if (content !== editor.getMarkdown()) {
      editor.setMarkdown(content);
      editor.clearUndoRedo?.();
    }
    lightbox = useImageLightbox(editor);
  };

  const toggleToolbar = () => {
    const toggle = getEditor().toolbar.toolbarHandlers.settings;
    if (typeof toggle === 'function') toggle('toggleToolbar');
  };

  const destroy = () => {
    const editor = instance.value;
    detachOutline?.();
    detachOutline = undefined;
    instance.value = null;
    lightbox?.destroy();
    lightbox = null;
    editor?.destroy();
  };

  return {
    instance,
    collapseOutline() {
      const editor = instance.value;
      if (!editor?.wrapperDom?.querySelector('.cherry-flex-toc__full')) return false;
      editor.toggleToc('pure');
      return true;
    },
    scrollArea(mode: EditorMode) {
      return mode === 'previewOnly'
        ? instance.value?.previewer.getDomContainer()
        : instance.value?.wrapperDom?.querySelector<HTMLElement>('.cm-scroller');
    },
    toggleMobile() {
      const preview = getEditor().previewer;
      preview.removeScroll();
      try {
        preview.changePreviewToMobile(!preview.isMobilePreview);
        return preview.isMobilePreview;
      } finally {
        preview.bindScroll();
      }
    },
    codeSettings() {
      const editor = instance.value;
      if (!editor) return null;
      return {
        wrap: editor.getCodeWrap() === 'wrap',
        theme: editor.wrapperDom?.dataset.codeBlockTheme,
        setWrap: (wrap: boolean) => editor.setCodeWrap(wrap ? 'wrap' : 'nowrap'),
        setTheme: (name: string) => editor.setCodeBlockTheme(name),
      };
    },
    mount,
    destroy,
    focus: () => getEditor().editor?.focus(),
    rememberCursor: () => {
      const cursor = getEditor().editor?.getCursor();
      if (cursor) return () => getEditor().editor?.setCursor(cursor.line, cursor.ch);
    },
    getMarkdown: () => getEditor().getMarkdown(),
    setMarkdown: (content: string, resetHistory = false) => {
      const editor = getEditor();
      editor.setMarkdown(content);
      if (resetHistory) editor.clearUndoRedo?.();
    },
    scrollPreviewToTop: () => getEditor().previewer.scrollToTop(0, 'instant'),
  };
}

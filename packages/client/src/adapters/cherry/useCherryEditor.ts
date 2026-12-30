import { ensureSyntaxTree } from '@codemirror/language';
import { markInsertion, decorate, suggest } from './decorations';
import type { ReviewMarks } from '../decorations';
import { attachOutline } from './useOutline';
import { applyTheme, currentTheme, isTheme } from '@/services/theme';
import { shallowRef, watch } from 'vue';
import { applyCherryLocale, createCherry } from './config';
import { codeAppearance } from './renderOptions';
import { currentLocale } from '@/i18n';
import type { WriteTarget, CherryEditorInstance } from '@/adapters/editorTypes';
import { useImageLightbox } from './useImageLightbox';
import { usePreferencesStore, type EditorMode } from '@/store';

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
    codeAppearance.value = {
      theme: editor.wrapperDom?.dataset.codeBlockTheme || 'twilight',
      wrap: editor.getCodeWrap() === 'wrap',
    };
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
        setWrap: (wrap: boolean) => {
          editor.setCodeWrap(wrap ? 'wrap' : 'nowrap');
          codeAppearance.value.wrap = wrap;
        },
        setTheme: (name: string) => {
          editor.setCodeBlockTheme(name);
          codeAppearance.value.theme = name;
        },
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
    decorate(marks?: ReviewMarks) {
      if (instance.value) decorate(instance.value.getCodeMirror(), marks);
    },
    completionPoint(context: number, code: boolean) {
      const view = getEditor().getCodeMirror();
      const { doc, selection } = view.state;
      const { head, empty } = selection.main;
      if (!view.hasFocus || !empty || selection.ranges.length !== 1 || head !== doc.lineAt(head).to) return;
      if (!code) {
        const tree = ensureSyntaxTree(view.state, head, 30);
        if (!tree) return;
        let node = tree.resolveInner(head, -1);
        while (true) {
          if (['CodeText', 'FencedCode', 'CodeBlock'].includes(node.name)) return;
          if (!node.parent) break;
          node = node.parent;
        }
      }
      return {
        doc,
        suggest: (text: string) => suggest(view, head, text),
        position: head,
        prefix: doc.sliceString(Math.max(0, head - 2 * context), head),
        insert: (text: string) => view.dispatch({ ...view.state.replaceSelection(text), scrollIntoView: true }),
      };
    },
    selectExcerpt(markdown: string, from: number, to: number) {
      const view = getEditor().getCodeMirror();
      if (view.state.doc.toString() !== markdown) return false;
      view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
      return true;
    },
    markInsertion(visible: boolean) {
      if (instance.value) markInsertion(instance.value.getCodeMirror(), visible);
    },
    captureRange() {
      const view = getEditor().getCodeMirror();
      const { doc, selection } = view.state;
      const { from, to } = selection.main;
      return {
        selection: doc.sliceString(from, to),
        propose(text: string) {
          return { before: doc.toString(), after: doc.sliceString(0, from) + text + doc.sliceString(to) };
        },
        apply(target: WriteTarget, text: string) {
          const start = { insert: to, document: 0, selection: from, start: 0, end: doc.length }[target];
          // 块级 Markdown 必须独占一行，避免标题与前一段正文拼接。
          const block = target === 'insert' && /^(?:#{1,6} |[-*+] |\d+\. |> |~~~|`{3})|\n\n/.test(text);
          const before = (target === 'end' && doc.length > 0) || (block && doc.lineAt(to).from !== to) ? '\n\n' : '';
          const after = (target === 'start' && doc.length > 0) || (block && doc.lineAt(to).to !== to) ? '\n\n' : '';
          const insert = before + text + after;
          const end = { insert: to, selection: to, document: doc.length, start: 0, end: doc.length }[target];
          view.dispatch({
            changes: {
              from: start,
              to: end,
              insert,
            },
            selection: { anchor: start + view.state.toText(before + text).length },
            scrollIntoView: true,
          });
        },
      };
    },
    setMarkdown: (content: string, resetHistory = false) => {
      const editor = getEditor();
      editor.setMarkdown(content);
      if (resetHistory) editor.clearUndoRedo?.();
    },
    scrollPreviewToTop: () => getEditor().previewer.scrollToTop(0, 'instant'),
  };
}

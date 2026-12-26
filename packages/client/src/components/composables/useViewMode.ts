import { computed, onScopeDispose, watch } from 'vue';
import { usePreferencesStore, type EditorMode } from '../../store';
import type { EditorSession } from './useEditorAdapter';

export type ViewMode = EditorMode | 'wysiwyg';

export function useViewMode(editor: EditorSession) {
  const preferences = usePreferencesStore();
  const activeViewMode = computed<ViewMode>(() =>
    editor.activeEngine.value === 'milkdown' ? 'wysiwyg' : preferences.editorMode,
  );
  const focusMode = computed(() => preferences.focusMode);
  const widthMode = computed(() => preferences.display.widthMode);
  const containers = ['markdown-editor', 'milkdown-editor'];

  const scrollArea = (mode: ViewMode) => {
    if (mode === 'wysiwyg') return document.getElementById('milkdown-editor');
    if (mode === 'previewOnly') return editor.cherry.value?.previewer.getDomContainer();
    return editor.cherry.value?.wrapperDom?.querySelector<HTMLElement>('.cm-scroller');
  };
  const applyViewMode = (mode: ViewMode) => {
    void editor.run(async () => {
      if (activeViewMode.value === mode) return;
      const from = scrollArea(activeViewMode.value);
      const ratio = from ? from.scrollTop / Math.max(1, from.scrollHeight - from.clientHeight) : 0;
      if (mode === 'wysiwyg') {
        if (!(await editor.switchEngine('milkdown'))) return;
      } else {
        if (editor.activeEngine.value !== 'cherry' && !(await editor.switchEngine('cherry'))) return;
        editor.cherry.value?.switchModel(mode, preferences.toolbarVisible);
        preferences.setEditorMode(mode);
        editor.cherry.value?.editor?.refresh?.();
      }
      const to = scrollArea(mode);
      if (to && from !== to) to.scrollTop = ratio * Math.max(0, to.scrollHeight - to.clientHeight);
    });
  };

  const showFocusWidth = computed(() => focusMode.value && activeViewMode.value !== 'edit&preview');

  watch(
    [focusMode, showFocusWidth, widthMode, editor.activeEngine, () => preferences.display.fixedWidthValue],
    ([focus, singleColumn, width, engine, px]) => {
      document.body.classList.toggle('cherry-focus-mode', focus);
      document.body.style.setProperty('--fixed-content-width', `${px}px`);
      const active = engine === 'cherry' ? 'markdown-editor' : 'milkdown-editor';
      for (const id of containers) {
        const classes = document.getElementById(id)?.classList;
        classes?.toggle('fixed-width', singleColumn && active === id && width === 'fixed');
        classes?.toggle('auto-width', singleColumn && active === id && width === 'auto');
      }
      editor.cherry.value?.editor?.refresh?.();
    },
    { immediate: true, flush: 'post' },
  );

  onScopeDispose(() => {
    document.body.classList.remove('cherry-focus-mode');
    document.body.style.removeProperty('--fixed-content-width');
    for (const id of containers) document.getElementById(id)?.classList.remove('fixed-width', 'auto-width');
  });

  return { activeViewMode, applyViewMode, focusMode, showFocusWidth };
}

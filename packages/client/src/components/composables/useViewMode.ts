import { computed, onScopeDispose, watch } from 'vue';
import { usePreferencesStore, type EditorMode } from '../../store';
import type { ClientEditor } from './useEditorAdapter';

export type ViewMode = EditorMode | 'wysiwyg';

export function useViewMode(editor: ClientEditor) {
  const preferences = usePreferencesStore();
  const activeViewMode = computed<ViewMode>(() =>
    editor.activeEngine.value === 'milkdown' ? 'wysiwyg' : preferences.editorMode,
  );
  const focusMode = computed(() => preferences.focusMode);
  const widthMode = computed(() => preferences.display.widthMode);
  const containers = ['markdown-editor', 'milkdown-editor'];

  const setModel = (mode: EditorMode, toolbar = true) => {
    const cherry = editor.cherry.value;
    if (!cherry) return;
    cherry.switchModel(mode, toolbar);
    preferences.setEditorMode(mode);
    cherry.editor?.refresh?.();
  };

  const applyViewMode = (mode: ViewMode) => {
    void editor.run(async () => {
      if (activeViewMode.value === mode) return;
      if (mode === 'wysiwyg') {
        await editor.switchEngine('milkdown');
        return;
      }
      if (editor.activeEngine.value !== 'cherry' && !(await editor.switchEngine('cherry'))) return;
      setModel(mode);
    });
  };

  watch(
    [editor.cherry, () => preferences.editorMode],
    ([cherry, mode]) => {
      const icon = cherry?.wrapperDom?.querySelector('.cherry-sidebar .cherry-toolbar-pen i');
      icon?.setAttribute('class', mode === 'previewOnly' ? 'ch-icon ch-icon-pen' : 'ch-icon ch-icon-preview');
    },
    { immediate: true, flush: 'post' },
  );

  watch(
    [focusMode, editor.cherry],
    ([focus], previous) => {
      const cherry = editor.cherry.value;
      if (!cherry) return;
      cherry.focusMode = focus;
      if (focus) {
        if (preferences.editorMode !== 'previewOnly') setModel('editOnly', false);
      } else if (previous?.[0] && previous[1] === cherry) {
        setModel(preferences.editorMode, preferences.toolbarVisible);
      }
    },
    { immediate: true },
  );

  watch(
    [focusMode, widthMode, editor.activeEngine, () => preferences.display.fixedWidthValue],
    ([focus, width, engine, px]) => {
      document.body.classList.toggle('cherry-focus-mode', focus);
      document.body.style.setProperty('--fixed-content-width', `${px}px`);
      const active = engine === 'cherry' ? 'markdown-editor' : 'milkdown-editor';
      for (const id of containers) {
        const classes = document.getElementById(id)?.classList;
        classes?.toggle('fixed-width', focus && active === id && width === 'fixed');
        classes?.toggle('auto-width', focus && active === id && width === 'auto');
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

  return {
    activeViewMode,
    focusMode,
    widthMode,
    applyViewMode,
    toggleFocusMode: () => preferences.setFocusMode(!focusMode.value),
    toggleWidthMode: () => preferences.setWidthMode(widthMode.value === 'fixed' ? 'auto' : 'fixed'),
  };
}

import { computed, onScopeDispose, watchPostEffect } from 'vue';
import { usePreferencesStore, type EditorMode } from '@/store';
import type { EditorSession } from './useEditorAdapter';

export type ViewMode = EditorMode | 'wysiwyg';

export function useViewMode(editor: EditorSession) {
  const preferences = usePreferencesStore();
  const activeViewMode = computed<ViewMode>(() =>
    editor.activeEngine.value === 'milkdown' ? 'wysiwyg' : preferences.editorMode,
  );
  const focusMode = computed(() => preferences.focusMode);
  const containers = ['markdown-editor', 'milkdown-editor'];

  const applyViewMode = (mode: ViewMode) => {
    void editor.run(async () => {
      if (activeViewMode.value === mode) return;
      const from = editor.scrollArea(activeViewMode.value);
      const ratio = from ? from.scrollTop / Math.max(1, from.scrollHeight - from.clientHeight) : 0;
      if (mode === 'wysiwyg') {
        if (!(await editor.switchEngine('milkdown'))) return;
      } else {
        if (editor.activeEngine.value !== 'cherry' && !(await editor.switchEngine('cherry'))) return;
        editor.switchModel(mode);
        preferences.setEditorMode(mode);
        editor.refresh();
      }
      const to = editor.scrollArea(mode);
      if (to && from !== to) to.scrollTop = ratio * Math.max(0, to.scrollHeight - to.clientHeight);
    });
  };

  const showFocusWidth = computed(() => focusMode.value && activeViewMode.value !== 'edit&preview');

  // 首次恢复专注模式时也要等两个编辑器容器渲染完成。
  watchPostEffect(() => {
    const { widthMode, fixedWidthValue } = preferences.display;
    document.body.classList.toggle('cherry-focus-mode', focusMode.value);
    document.body.style.setProperty('--client-fixed-content-width', `${fixedWidthValue}px`);
    const active = editor.activeEngine.value === 'cherry' ? 'markdown-editor' : 'milkdown-editor';
    for (const id of containers) {
      const classes = document.getElementById(id)?.classList;
      const enabled = showFocusWidth.value && active === id;
      classes?.toggle('fixed-width', enabled && widthMode === 'fixed');
      classes?.toggle('auto-width', enabled && widthMode === 'auto');
    }
    editor.refresh();
  });

  onScopeDispose(() => {
    document.body.classList.remove('cherry-focus-mode');
    document.body.style.removeProperty('--client-fixed-content-width');
    for (const id of containers) document.getElementById(id)?.classList.remove('fixed-width', 'auto-width');
  });

  return { activeViewMode, applyViewMode, focusMode, showFocusWidth };
}

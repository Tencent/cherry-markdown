import { inject, onMounted, onScopeDispose, provide, ref, type InjectionKey, type Ref } from 'vue';
import type { ClientEditor } from './useEditorAdapter';
import { usePreferencesStore } from '../../store';

type Panel = 'view' | 'width' | 'stats' | 'theme' | 'code' | 'export' | 'outline';
const panelKey: InjectionKey<Ref<Panel | null>> = Symbol('editorPanels');

export function provideEditorPanels(editor: ClientEditor, dialogOpen: () => boolean) {
  const panel = ref<Panel | null>(null);
  provide(panelKey, panel);
  const preferences = usePreferencesStore();
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing || event.repeat || event.defaultPrevented || dialogOpen()) return;
    if (panel.value) panel.value = null;
    else if (editor.cherry.value?.wrapperDom?.querySelector('.cherry-flex-toc__full')) {
      editor.cherry.value.toggleToc('pure');
    } else if (preferences.focusMode) preferences.setFocusMode(false);
    else return;
    event.preventDefault();
  };
  onMounted(() => window.addEventListener('keydown', onKey));
  onScopeDispose(() => window.removeEventListener('keydown', onKey));
  return panel;
}

export function useEditorPanels() {
  const panel = inject(panelKey)!;
  const popup = (id: Panel) => ({
    visible: panel.value === id,
    trigger: 'click' as const,
    onVisibleChange(show: boolean) {
      if (show) panel.value = id;
      else if (panel.value === id) panel.value = null;
    },
  });
  return { panel, popup };
}

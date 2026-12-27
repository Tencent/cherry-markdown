import { ref, watch, type Ref } from 'vue';
import type { ClientEditor } from './useEditorAdapter';

export function useEditorFocus(
  editor: Pick<ClientEditor, 'switching' | 'activeViewMode' | 'focusMode' | 'focus'>,
  ready: Ref<boolean>,
  closing: Ref<boolean>,
  dialogOpen: () => boolean,
) {
  const emptyPreview = ref<HTMLElement | null>(null);
  const focusDocument = () => {
    if (!ready.value || editor.switching.value || closing.value || dialogOpen()) return;
    if (editor.activeViewMode.value === 'previewOnly') emptyPreview.value?.querySelector('button')?.focus();
    else editor.focus();
  };
  // 等分段控件完成原生 radio 的焦点处理，且新编辑器已经解除 inert。
  watch(
    [ready, editor.activeViewMode, editor.focusMode, editor.switching],
    (_current, _previous, onCleanup) => {
      const frame = requestAnimationFrame(focusDocument);
      onCleanup(() => cancelAnimationFrame(frame));
    },
    { flush: 'post' },
  );

  return { emptyPreview, focusDocument };
}

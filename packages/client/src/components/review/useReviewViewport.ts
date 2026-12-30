import { computed, ref, onMounted, onBeforeUnmount, watch, watchPostEffect, type Ref } from 'vue';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import type { Review } from '@/composables/useReview';
import { reviewMarks } from '@/adapters/decorations';
import type { useComparison } from './useComparison';

export function useReviewViewport(
  editor: ClientEditor,
  review: Review,
  comparison: ReturnType<typeof useComparison>,
  panelVisible: Ref<boolean>,
) {
  const { before, changes, confirming, current, decisions, display, history, jump, parts } = comparison;
  const root = ref<HTMLElement>();
  const isSplitView = computed(() => editor.activeViewMode.value === 'edit&preview');
  const isPreviewOnly = computed(() => editor.activeViewMode.value === 'previewOnly');
  const previewSize = ref<{ width: string; height: string }>();
  watchPostEffect((cleanup) => {
    if (review.history.value || !isSplitView.value || editor.switching.value) return;
    const pane = editor.scrollArea('previewOnly');
    if (!pane) return;
    const observer = new ResizeObserver(() => {
      previewSize.value = { width: `${pane.offsetWidth}px`, height: `${pane.offsetHeight}px` };
    });
    observer.observe(pane);
    cleanup(() => observer.disconnect());
  });
  function selectMark(event: MouseEvent) {
    if (!(event.target instanceof Element) || display.value !== 'diff') return;
    const mark = event.target.closest<HTMLElement>('[data-review-index]');
    if (!mark?.closest('.cm-content,.ProseMirror')) return;
    jump(Number(mark.dataset.reviewIndex));
  }
  let previous = '';
  watchPostEffect(() => {
    const mode = editor.activeViewMode.value;
    if (editor.switching.value) return;
    const key = [mode, current.value, review.history.value, history.activeId.value, display.value].join('/');
    if (review.history.value || isPreviewOnly.value || !parts.value.length || display.value === 'before') {
      editor.decorate();
      previous = '';
      return;
    }
    editor.decorate(reviewMarks(parts.value, decisions.value, current.value, display.value, key !== previous));
    previous = key;
  });
  onBeforeUnmount(() => {
    if (!editor.switching.value) editor.decorate();
  });
  const reveal = () => {
    if (isSplitView.value) {
      const pane = root.value?.querySelector<HTMLElement>('.review-result');
      const line = changes.value[current.value]?.line;
      if (pane && line)
        pane.scrollTop = ((line - 1) / before.value.split('\n').length) * pane.scrollHeight - pane.clientHeight / 3;
      return;
    }
    const active = root.value?.querySelector<HTMLElement>('.review-block.is-current');
    if (!active) return;
    active.scrollIntoView({ block: 'nearest' });
  };
  onMounted(reveal);
  watch([current, parts, previewSize, editor.activeViewMode, display, panelVisible], reveal, { flush: 'post' });
  watch(editor.activeViewMode, () => {
    display.value = 'diff';
    confirming.value = false;
  });

  const actionBar = ref<HTMLElement>();
  let frame = 0;
  function position() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const bar = actionBar.value;
      const parent = bar?.offsetParent;
      if (!bar || !parent) return;
      const mark = parent.querySelector('[data-review-index].is-current,.review-block.is-current');
      const line = mark?.closest('.cm-line,.ProseMirror p,.ProseMirror h1,.ProseMirror h2,.review-block');
      const rect = line?.getBoundingClientRect();
      const box = parent.getBoundingClientRect();
      const top = rect ? rect.bottom - box.top - 43 : 0;
      const end =
        (root.value?.querySelector('.review-result,.review-rail')?.getBoundingClientRect().left ?? box.right) -
        box.left;
      if (
        !rect ||
        top < 64 ||
        top + bar.offsetHeight > box.height - 36 ||
        bar.offsetWidth > end ||
        display.value !== 'diff'
      ) {
        bar.classList.remove('floating');
        return;
      }
      bar.style.left = `${Math.max(4, Math.min(end - bar.offsetWidth - 4, rect.left - box.left))}px`;
      bar.style.top = `${top}px`;
      bar.classList.add('floating');
    });
  }
  function navigate(e: KeyboardEvent) {
    if (
      review.history.value ||
      !e.altKey ||
      e.isComposing ||
      confirming.value ||
      document.querySelector('.t-dialog__ctx:not([style*="display: none"]) .t-dialog:focus-within')
    )
      return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    jump(current.value + (e.key === 'ArrowUp' ? -1 : 1));
  }
  onMounted(() => {
    document.addEventListener('click', selectMark, true);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    document.addEventListener('keydown', navigate, true);
  });
  onBeforeUnmount(() => {
    document.removeEventListener('click', selectMark, true);
    document.removeEventListener('scroll', position, true);
    window.removeEventListener('resize', position);
    document.removeEventListener('keydown', navigate, true);
    cancelAnimationFrame(frame);
  });
  watch(
    [current, parts, panelVisible, display, previewSize, editor.activeViewMode, () => decisions.value[current.value]],
    () => {
      root.value?.querySelector('.review-entry.active')?.scrollIntoView({ block: 'nearest' });
      position();
    },
    { flush: 'post', immediate: true },
  );
  return { root, actionBar, isSplitView, isPreviewOnly, previewSize };
}

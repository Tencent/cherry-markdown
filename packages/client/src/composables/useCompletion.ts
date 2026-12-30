import { completionDefaults, type CompletionOptions } from '@/services/ai/settings';
import { computed, shallowRef, watch, type Ref } from 'vue';
import { t } from '@/i18n';
import { generate } from '@/services/ai/client';
import { type ModelConfig } from '@/services/ai/protocol';
import type { ClientEditor } from './useEditorAdapter';
import { notifyWarning } from '@/utils/notifications';

type Point = NonNullable<ReturnType<ClientEditor['completionPoint']>>;
export function samePoint(a: Point, b?: Point) {
  return a.doc === b?.doc && a.position === b.position && a.prefix === b.prefix;
}

export function useCompletion(
  editor: ClientEditor,
  config: Ref<ModelConfig>,
  enabled: Ref<boolean>,
  revision: Ref<number>,
  disable: () => void,
  options?: Ref<CompletionOptions>,
  run = generate,
  onAccepted?: (content: string, model: string) => void,
) {
  const request = shallowRef<AbortController>();
  const ghost = shallowRef<{ text: string; model: string; remove: () => void }>();
  watch(
    [enabled, config, revision, () => options?.value],
    (_, __, cleanup) => {
      if (!enabled.value || editor.switching.value || editor.activeViewMode.value === 'previewOnly') return;
      const settings = options?.value ?? completionDefaults;
      const pointAtCursor = () => editor.completionPoint(settings.context, settings.code);
      let timer: ReturnType<typeof setTimeout>;
      let anchor: Point | undefined;
      let frame: number | undefined;
      const clear = () => {
        if (frame !== undefined) cancelAnimationFrame(frame);
        frame = undefined;
        clearTimeout(timer);
        request.value?.abort();
        request.value = undefined;
        const previous = ghost.value;
        ghost.value = undefined;
        previous?.remove();
        anchor = undefined;
      };
      const valid = () => anchor && samePoint(anchor, pointAtCursor());
      async function suggest() {
        const point = anchor;
        if (!point || !valid()) return;
        const controller = new AbortController();
        request.value = controller;
        const timeout = setTimeout(() => {
          if (request.value === controller) {
            controller.abort(new DOMException('Timeout', 'TimeoutError'));
            clear();
          }
        }, 15000);
        try {
          const { model } = config.value;
          const response = await run(
            config.value,
            [
              { role: 'system', content: t('ai.ghostPrompt', { length: settings.length }) },
              { role: 'user', content: Array.from(point.prefix).slice(-settings.context).join('') },
            ],
            controller.signal,
            { inline: true },
          );
          if (controller.signal.aborted || !valid()) return;
          const text = Array.from(response.split(/\r?\n/)[0]).slice(0, settings.length).join('').trimEnd();
          if (!text || point.prefix.endsWith(text) || text.startsWith(point.prefix)) return;
          ghost.value = { text, model, remove: point.suggest(text) };
        } catch (error) {
          if (!controller.signal.aborted) {
            disable();
            notifyWarning(String(error));
          }
        } finally {
          clearTimeout(timeout);
          if (request.value === controller) request.value = undefined;
        }
      }
      let composingTarget: EventTarget | null = null;
      function resetInput() {
        composingTarget = null;
        clear();
      }
      function input(e: Event) {
        clear();
        const previousTarget = composingTarget;
        composingTarget = e instanceof InputEvent && e.isTrusted && e.isComposing ? e.target : null;
        if (!editor.isBodyInput(e, previousTarget)) return;
        // Both editors reconcile their DOM after input. Bind the debounce to that
        // document and cursor instead of reading an unrelated edit when it expires.
        const start = performance.now();
        frame = requestAnimationFrame(() => {
          frame = undefined;
          const point = pointAtCursor();
          if (!point?.prefix.trim()) return;
          anchor = point;
          timer = setTimeout(() => void suggest(), Math.max(0, settings.delay - (performance.now() - start)));
        });
      }
      function keydown(e: KeyboardEvent) {
        if (
          e.key === 'Tab' &&
          ghost.value &&
          !e.isComposing &&
          !e.shiftKey &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          valid()
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
          const { text, model } = ghost.value;
          const point = anchor;
          clear();
          const before = editor.getMarkdown();
          point?.insert(text);
          const content = editor.getMarkdown();
          if (content !== before) onAccepted?.(content, model);
          return;
        }
        if (e.key === 'Escape' && ghost.value) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        clear();
      }
      const selection = () => {
        if (anchor && !valid()) clear();
      };
      const events: Record<string, EventListener> = {
        // Remove the widget before the browser edits its surrounding DOM, even without keydown.
        beforeinput: clear,
        input,
        compositionend: input,
        compositionstart: resetInput,
        keydown: (e) => keydown(e as KeyboardEvent),
        pointerdown: clear,
        focusout: resetInput,
        selectionchange: selection,
      };
      for (const [name, handler] of Object.entries(events)) window.addEventListener(name, handler, true);
      cleanup(() => {
        clear();
        for (const [name, handler] of Object.entries(events)) window.removeEventListener(name, handler, true);
      });
    },
    { flush: 'sync', immediate: true },
  );
  return { ghost, completing: computed(() => !!request.value) };
}

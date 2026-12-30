import { computed, ref, shallowRef, watch, onBeforeUnmount, onMounted, reactive, type ComputedRef } from 'vue';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import type { Proposal } from '@/composables/useReview';
import { useAi } from '@/composables/useAi';
import { endpoint, needsKey } from '@/services/ai/protocol';
import { prepare, type Mode } from '@/services/ai/skills';
import { contentDigest } from '@/utils/contentDigest';
import type { Generation } from '@/services/ai/generationHistory';
import { t } from '@/i18n';

interface Source {
  id: string;
  markdown: string;
  source: string;
  proposal?: Proposal;
}

export function useGenerationSession(
  editor: ClientEditor,
  active: ComputedRef<boolean>,
  review: (proposal: Proposal) => void,
) {
  const ai = useAi();
  const history = ai.generations;
  const { mode } = history;
  const running = reactive(new Set<Mode>());
  const library = ref(false);
  const skills = reactive<Partial<Record<Mode, string>>>({});
  const prompts = reactive<Record<Mode, string>>({ write: '', polish: '', summary: '' });

  const options = computed(() =>
    [...ai.preferences.value.builtins, ...ai.preferences.value.skills].filter((s) => s.enabled !== false),
  );
  const polish = computed(() => options.value.some((s) => s.mode === 'polish'));
  const host = computed(() =>
    ai.modelEnabled.value && ai.config.value.model && !needsKey(ai.config.value) ? endpoint(ai.config.value).host : '',
  );
  const selection = ref('');
  const whole = ref(true);
  function updateSelection() {
    if (editor.switching.value || !active.value) return;
    const text = editor.captureRange()?.selection ?? '';
    if (text !== selection.value) {
      selection.value = text;
      whole.value = !text;
    }
  }
  function selectionChanged() {
    if (document.activeElement?.closest('#markdown-editor,#milkdown-editor')) updateSelection();
  }
  function choose(id: Mode) {
    library.value = false;
    mode.value = id;
    updateSelection();
  }
  function open(item: Generation, reuse = false) {
    choose(item.mode);
    skills[item.mode] = item.skill;
    prompts[item.mode] = item.instruction;
    if (reuse) history.selected.value[item.mode] = undefined;
    else history.choose(item);
  }
  watch(
    ai.requestedMode,
    (id) => {
      if (id) {
        choose(id);
        ai.requestedMode.value = undefined;
      }
    },
    { immediate: true },
  );

  watch([active, editor.activeViewMode, editor.switching], updateSelection, { flush: 'post' });
  watch(
    editor.documentVersion,
    () => {
      library.value = false;
      selection.value = '';
      whole.value = true;
    },
    { flush: 'sync' },
  );
  onMounted(() => {
    updateSelection();
    document.addEventListener('selectionchange', selectionChanged);
    document.addEventListener('focusout', updateSelection);
    void history.load();
  });
  onBeforeUnmount(() => {
    document.removeEventListener('selectionchange', selectionChanged);
    document.removeEventListener('focusout', updateSelection);
  });
  function createPane(key: Mode) {
    const visible = computed(() => active.value && !library.value && mode.value === key);
    const { current, versions } = history.panes[key];
    const instruction = computed({ get: () => prompts[key], set: (value) => (prompts[key] = value) });
    const busy = computed(() => running.has(key));
    const available = computed(() => options.value.filter((s) => s.mode === key));
    const skill = computed(() => available.value.find((item) => item.name === skills[key]) ?? available.value[0]);
    const partial = ref('');
    const elapsed = ref(0);
    const error = ref('');
    const sourceRecord = shallowRef<Source>();
    const original = computed(() => (sourceRecord.value?.id === current.value?.id ? sourceRecord.value : undefined));
    const stale = computed(() => !!original.value && original.value.markdown !== editor.content.value);
    let cancel: (() => void) | undefined;
    function stop() {
      cancel?.();
    }
    function follow(from: number, to: number, advice: string) {
      const source = original.value?.markdown;
      if (
        !polish.value ||
        running.has('polish') ||
        !source ||
        editor.switching.value ||
        editor.getMarkdown() !== source ||
        !editor.selectExcerpt(source, from, to)
      ) {
        error.value = t('ai.selectedHint');
        return;
      }
      choose('polish');
      history.selected.value.polish = undefined;
      whole.value = false;
      prompts.polish = advice;
    }

    watch(
      editor.documentVersion,
      () => {
        stop();
        sourceRecord.value = undefined;
        prompts[key] = '';
        history.selected.value[key] = undefined;
        error.value = '';
      },
      { flush: 'sync' },
    );
    watch([ai.config, ai.modelEnabled], stop);
    onBeforeUnmount(stop);
    async function run() {
      if (!host.value) {
        ai.open('ai');
        return;
      }
      const selected = skill.value;
      if (!selected || busy.value || editor.switching.value) return;
      error.value = '';
      const { name, mode: task } = selected;
      const controller = new AbortController();
      const started = Date.now();
      const model = ai.config.value;
      const brief = instruction.value.trim();
      const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
      const tick = setInterval(() => (elapsed.value = Date.now() - started), 200);
      const timeout = setTimeout(() => {
        controller.abort(new DOMException('Timeout', 'TimeoutError'));
        stop();
        error.value = t('ai.timeout');
      }, 120000);
      let context = '';
      function save(text: string, unfinished: boolean) {
        const item: Generation = {
          id,
          mode: task,
          skill: name,
          model: model.model,
          instruction: brief,
          time: started,
          duration: Date.now() - started,
          text,
          partial: unfinished,
          context,
        };
        void history.add(item);
      }
      function finish() {
        clearInterval(tick);
        clearTimeout(timeout);
        if (cancel !== interrupt) return;
        cancel = undefined;
        partial.value = '';
        running.delete(key);
      }
      function interrupt() {
        controller.abort();
        if (partial.value.trim()) save(partial.value, true);
        finish();
      }
      cancel = interrupt;
      try {
        const markdown = editor.getMarkdown();
        const range = editor.captureRange();
        if (!range) throw new Error(t('ai.notReady'));
        if (selected.mode === 'polish' && !whole.value && (!range.selection || range.selection !== selection.value))
          throw new Error(t('ai.selectedHint'));
        const { target, messages } = prepare(selected, brief, markdown, range.selection, whole.value);
        const source = target === 'selection' ? range.selection : markdown;
        elapsed.value = 0;
        running.add(key);
        context = target === 'insert' ? '' : target + (await contentDigest(source));
        if (controller.signal.aborted) return;
        const text = await ai.requests.run(model, messages, controller.signal, {
          onDelta: (delta) => {
            if (cancel === interrupt && !controller.signal.aborted) partial.value += delta;
          },
        });
        if (controller.signal.aborted) return;
        let proposal: Proposal | undefined;
        if (target === 'document' || target === 'selection') {
          const projection = target === 'selection' ? range.propose(text) : { before: markdown, after: text };
          proposal = {
            ...projection,
            model: model.model,
            markdown,
            selection: target === 'selection',
            instruction: brief || selected.name,
          };
        }
        if (target !== 'insert') sourceRecord.value = { id, markdown, source, proposal };
        save(text, false);
        if (proposal && visible.value && !editor.switching.value && editor.getMarkdown() === markdown) review(proposal);
      } catch (e) {
        if (!controller.signal.aborted) {
          if (partial.value.trim()) save(partial.value, true);
          error.value = e instanceof Error ? e.message : String(e);
        }
      } finally {
        finish();
      }
    }
    return {
      current,
      versions,
      visible,
      busy,
      skill,
      available,
      instruction,
      original,
      stale,
      error,
      elapsed,
      partial,
      stop,
      follow,
      run,
    };
  }
  const panes = { write: createPane('write'), polish: createPane('polish'), summary: createPane('summary') };
  return { ai, history, library, mode, skills, host, selection, whole, polish, choose, open, panes, running };
}

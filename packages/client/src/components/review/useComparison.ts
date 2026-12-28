import { computed, ref, shallowRef, watch, reactive, markRaw } from 'vue';
import { compareDocument, project, rebase, type Part, type Decisions, type Decision } from '@/services/review';
import type { Review } from '@/composables/useReview';
import { useVersionHistory } from '../history/useVersionHistory';

interface Progress {
  snapshot?: Part[];
  focus: number;
  choices: Decisions;
}
export function useComparison(review: Review) {
  const session = review.session.value!;
  const { proposal, baseline, filePath } = session;
  const history = useVersionHistory({ visible: true, filePath, baseline, removeHistory: review.remove });
  const progress = reactive(new Map<string, Progress>());
  const version = history.activeVersion;
  const source = computed(() => (review.history.value ? version.value?.id : 'ai'));
  const active = computed(() => progress.get(source.value ?? ''));
  const parts = shallowRef<Part[]>([]);
  const failed = ref(false);
  const pending = ref(false);
  const display = ref('diff');
  const confirming = ref(false);
  const changes = computed(() => parts.value.filter((p) => p.index >= 0));
  const current = computed(() => active.value?.focus ?? 0);
  const decisions = computed(() => active.value?.choices ?? {});
  const result = computed(() => project(parts.value, decisions.value));
  const kept = computed(() => Object.values(decisions.value).filter((v) => v === 'keep').length);
  const count = computed(() => changes.value.length - kept.value);
  const waiting = computed(() => changes.value.length - Object.keys(decisions.value).length);
  const { live } = review;
  const before = live;
  function update(entry: Progress, previous: Part[]) {
    const next = rebase(previous, live.value, entry.choices);
    const snapshot = markRaw(next.parts);
    const focus = Math.max(0, Math.min(entry.focus, snapshot.filter((p) => p.index >= 0).length - 1));
    Object.assign(entry, { snapshot, choices: next.choices, focus });
    if (entry === active.value) parts.value = snapshot;
  }
  watch(live, () => {
    confirming.value = false;
    for (const entry of progress.values()) if (entry.snapshot) update(entry, entry.snapshot);
  });
  const target = computed(() => (review.history.value ? version.value?.content : proposal?.after));

  watch(
    source,
    (id, _, cleanup) => {
      confirming.value = false;
      parts.value = [];
      failed.value = false;
      pending.value = false;
      display.value = 'diff';
      if (!id || target.value === undefined) return;
      if (!progress.has(id)) progress.set(id, { focus: 0, choices: {} });
      const entry = progress.get(id)!;
      if (entry.snapshot) {
        parts.value = entry.snapshot;
        return;
      }
      const a = review.history.value ? live.value : (proposal?.before ?? baseline);
      const finish = (data: Part[]) => {
        if (live.value !== a) update(entry, data);
        else {
          entry.snapshot = markRaw(data);
          parts.value = entry.snapshot;
        }
      };
      const b = target.value;
      if (a.length + b.length < 4096 || typeof Worker === 'undefined') {
        finish(compareDocument(a, b));
        return;
      }
      pending.value = true;
      try {
        const worker = new Worker(new URL('../history/diff.worker.ts', import.meta.url), { type: 'module' });
        cleanup(() => worker.terminate());
        worker.onmessage = ({ data }: MessageEvent<Part[]>) => {
          if (source.value === id) {
            finish(data);
            pending.value = false;
          }
          worker.terminate();
        };
        worker.onerror = () => {
          if (source.value === id) {
            failed.value = true;
            pending.value = false;
          }
          worker.terminate();
        };
        worker.postMessage([a, b]);
      } catch {
        failed.value = true;
        pending.value = false;
      }
    },
    { immediate: true },
  );

  function jump(index: number) {
    if (!active.value || !changes.value.length) return;
    display.value = 'diff';
    active.value.focus = (index + changes.value.length) % changes.value.length;
  }
  function decide(decision?: Decision) {
    const choices = decisions.value;
    const i = current.value;
    if (!decision) {
      delete choices[i];
      return;
    }
    choices[i] = decision;
    for (let step = 1; step < changes.value.length; step += 1) {
      const next = (i + step) % changes.value.length;
      if (!choices[next]) {
        jump(next);
        break;
      }
    }
  }
  function reset() {
    if (active.value) active.value.choices = {};
    jump(0);
  }
  return {
    history,
    proposal,
    filePath,
    parts,
    failed,
    pending,
    changes,
    current,
    decisions,
    result,
    kept,
    count,
    waiting,
    before,
    target,
    display,
    confirming,
    jump,
    decide,
    reset,
  };
}
export type Comparison = ReturnType<typeof useComparison>;

import { computed, ref, shallowRef, watch, reactive, markRaw } from 'vue';
import { compareDocument, project, rebase, type Part, type Decisions, type Decision } from '@/services/review';
import type { Proposal, Review } from '@/composables/useReview';
import { useVersionHistory } from '../history/useVersionHistory';

interface Progress {
  snapshot?: Part[];
  focus: number;
  choices: Decisions;
}
// Keep choices when the user returns from adjusting the same proposal.
const savedChoices = new WeakMap<Proposal, Progress>();
export function useComparison(review: Review) {
  const session = review.session.value!;
  const { proposal, baseline, filePath } = session;
  const history = useVersionHistory({
    get visible() {
      return review.history.value;
    },
    get savedAt() {
      return review.lastSaved?.value;
    },
    filePath,
    draftId: review.draftId,
    removeHistory: review.remove,
  });
  const progress = reactive(new Map<string, Progress>());
  if (proposal) {
    const existing = savedChoices.get(proposal);
    if (existing) progress.set('ai', existing);
    watch(review.live, () => savedChoices.delete(proposal), { once: true });
  }
  const version = history.activeVersion;
  const compareLive = ref(false);
  watch(review.history, () => {
    compareLive.value = false;
  });
  watch(history.versions, (list) => {
    if (!version.value) history.activeId.value = list[0]?.id ?? null;
  });
  const adjacent = computed(() => review.history.value && !compareLive.value);
  const source = computed(() => {
    if (!review.history.value) return 'ai';
    if (!version.value) return undefined;
    const base = compareLive.value ? 'live' : (history.previousVersion.value?.id ?? 'empty');
    return JSON.stringify([version.value.id, base]);
  });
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
  const count = computed(() => Object.values(decisions.value).filter((v) => v === 'accept').length);
  const waiting = computed(() => changes.value.length - Object.keys(decisions.value).length);
  const { live } = review;
  const before = computed(() => (adjacent.value ? (history.previousVersion.value?.content ?? '') : live.value));
  function update(entry: Progress, previous: Part[]) {
    const next = rebase(previous, live.value, entry.choices);
    const snapshot = markRaw(next.parts);
    const focus = Math.max(0, Math.min(entry.focus, snapshot.filter((p) => p.index >= 0).length - 1));
    Object.assign(entry, { snapshot, choices: next.choices, focus });
    if (entry === active.value) parts.value = snapshot;
  }
  watch(live, () => {
    confirming.value = false;
    // 历史目标是固定快照。正文改变后重新比较，避免套用旧行号上的决定。
    for (const [id, entry] of progress) {
      if (id !== 'ai') progress.delete(id);
      else if (entry.snapshot) update(entry, entry.snapshot);
    }
  });
  const target = computed(() => (review.history.value ? version.value?.content : proposal?.after));

  watch(
    [source, () => (review.history.value && source.value ? live.value : null)],
    ([id], _, cleanup) => {
      confirming.value = false;
      parts.value = [];
      failed.value = false;
      pending.value = false;
      display.value = 'diff';
      if (!id || target.value === undefined) return;
      if (!progress.has(id)) progress.set(id, { focus: 0, choices: {} });
      const entry = progress.get(id)!;
      if (id === 'ai' && proposal && live.value === baseline) savedChoices.set(proposal, entry);
      if (entry.snapshot) {
        parts.value = entry.snapshot;
        return;
      }
      const a = review.history.value ? before.value : (proposal?.before ?? baseline);
      const finish = (data: Part[]) => {
        if (id === 'ai' && live.value !== a) update(entry, data);
        else {
          entry.snapshot = markRaw(data);
          parts.value = entry.snapshot;
        }
      };
      const b = target.value;
      if (a.length + b.length < 4096 || typeof Worker === 'undefined') {
        finish(compareDocument(a, b, review.history.value));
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
        worker.postMessage([a, b, review.history.value]);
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
  function selectAll() {
    if (active.value) active.value.choices = Object.fromEntries(changes.value.map((p) => [p.index, 'accept']));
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
    compareLive,
    before,
    target,
    display,
    confirming,
    jump,
    decide,
    reset,
    selectAll,
  };
}
export type Comparison = ReturnType<typeof useComparison>;

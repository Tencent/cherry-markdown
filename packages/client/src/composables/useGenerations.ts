import { computed, ref, shallowRef } from 'vue';
import {
  listGenerations,
  saveGeneration,
  deleteGeneration,
  groupKey,
  type Generation,
} from '@/services/ai/generationHistory';
import type { Mode } from '@/services/ai/skills';

export function useGenerations() {
  const items = shallowRef<Generation[]>([]);
  const failed = ref(false);
  const status = ref<Record<string, 'saving' | 'failed'>>({});
  const selected = ref<Partial<Record<Mode, string>>>({});
  const mode = ref<Mode>('write');
  const groups = computed(() => {
    const result = new Map<string, Generation[]>();
    for (const item of items.value) {
      const key = groupKey(item);
      const group = result.get(key);
      if (group) group.push(item);
      else result.set(key, [item]);
    }
    return result;
  });
  function forMode(key: Mode) {
    const current = computed(() => items.value.find((item) => item.id === selected.value[key]));
    const versions = computed(() => (current.value ? (groups.value.get(groupKey(current.value)) ?? []) : []));
    return { current, versions };
  }
  const panes = { write: forMode('write'), polish: forMode('polish'), summary: forMode('summary') };
  const current = computed(() => panes[mode.value].current.value);
  const versions = computed(() => panes[mode.value].versions.value);
  function choose(item: Generation) {
    mode.value = item.mode;
    selected.value[item.mode] = item.id;
  }
  let serial = 0;
  async function load() {
    serial += 1;
    const request = serial;
    const started = Date.now();
    try {
      const records = await listGenerations();
      if (request !== serial) return;
      const local = items.value.filter((item) => status.value[item.id] || item.time >= started);
      const ids = new Set(local.map((item) => item.id));
      items.value = [...local, ...records.filter((item) => !ids.has(item.id))].sort((a, b) => b.time - a.time);
      failed.value = false;
    } catch {
      failed.value = true;
    }
  }
  async function add(item: Generation) {
    status.value[item.id] = 'saving';
    items.value = [item, ...items.value.filter((v) => v.id !== item.id)];
    selected.value[item.mode] = item.id;
    try {
      await saveGeneration(item);
      delete status.value[item.id];
    } catch {
      status.value[item.id] = 'failed';
    }
  }
  async function remove(item: Generation) {
    if (status.value[item.id] === 'saving') return;
    await deleteGeneration(item.id);
    serial += 1;
    if (selected.value[item.mode] === item.id)
      selected.value[item.mode] = groups.value.get(groupKey(item))?.find((v) => v.id !== item.id)?.id;
    items.value = items.value.filter((v) => v.id !== item.id);
    delete status.value[item.id];
  }
  return { panes, mode, items, groups, current, versions, status, failed, selected, choose, load, add, remove };
}

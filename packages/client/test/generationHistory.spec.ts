import { it, expect, vi, beforeEach } from 'vitest';
import { useGenerations } from '@/composables/useGenerations';
import { saveGeneration, deleteGeneration, listGenerations, type Generation } from '@/services/ai/generationHistory';

vi.mock('@/services/ai/generationHistory', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/ai/generationHistory')>()),
  saveGeneration: vi.fn(),
  deleteGeneration: vi.fn(),
  listGenerations: vi.fn(),
}));
function item(i: number): Generation {
  return {
    id: String(i),
    time: i,
    mode: 'write',
    instruction: '天气',
    skill: '编写',
    model: 'demo',
    text: `稿件${i}`,
    duration: 220,
    partial: false,
    context: '',
  };
}
beforeEach(() => vi.clearAllMocks());
it('groups across reloads without dropping early versions or merging different passages', async () => {
  const records = Array.from({ length: 7 }, (_, i) => item(i));
  vi.mocked(listGenerations).mockResolvedValueOnce(records);
  const history = useGenerations();
  await history.load();
  history.choose(records[0]);
  expect(history.versions.value.map((v) => v.id)).toEqual(['6', '5', '4', '3', '2', '1', '0']);
  await history.add({ ...item(8), instruction: '另一主题' });
  await history.add({ ...item(9), mode: 'polish', context: 'a' });
  await history.add({ ...item(10), mode: 'polish', context: 'b' });
  expect(history.groups.value.size).toBe(4);
  history.choose(records[2]);
  await history.remove(records[2]);
  expect(deleteGeneration).toHaveBeenCalledWith('2');
  expect(history.current.value?.id).toBe('6');
  expect(history.versions.value.length).toBe(6);
});
it('keeps a partial result on failed storage and retries without duplicating it', async () => {
  const history = useGenerations();
  const partial = { ...item(1), partial: true };
  vi.mocked(saveGeneration).mockRejectedValueOnce(new Error('quota'));
  await history.add(partial);
  expect(history.status.value['1']).toBe('failed');
  vi.mocked(listGenerations).mockResolvedValueOnce([]);
  await history.load();
  expect(history.current.value).toEqual(partial);
  await history.add(partial);
  expect(history.status.value['1']).toBeUndefined();
  expect(history.items.value).toEqual([partial]);
});

it('keeps the foreground version selected when other modes finish in the background', async () => {
  const history = useGenerations();
  const summary = { ...item(1), mode: 'summary' as const };
  await history.add(summary);
  history.choose(summary);
  await Promise.all([history.add(item(2)), history.add({ ...item(3), mode: 'polish' })]);
  expect(history.mode.value).toBe('summary');
  expect(history.current.value).toEqual(summary);
  expect(history.panes.write.current.value?.id).toBe('2');
  expect(history.panes.polish.current.value?.id).toBe('3');
});

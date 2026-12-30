import { effectScope, reactive } from 'vue';
import { ask } from '@tauri-apps/plugin-dialog';
import { expect, it, vi } from 'vitest';
import { useVersionHistory } from '@/components/history/useVersionHistory';

vi.mock('@tauri-apps/plugin-dialog', () => ({ ask: vi.fn() }));
vi.mock('@tauri-apps/plugin-fs', () => ({ readTextFile: async (path: string) => path }));
vi.mock('@/services/localVersions', () => ({
  DRAFT_KEY: 'drafts',
  listVersions: async (path: string) =>
    path === 'drafts'
      ? [
          { id: 'foreign', draftId: 'y' },
          { id: 'latest', draftId: 'x' },
          { id: 'unrelated', draftId: 'y' },
          { id: 'previous', draftId: 'x' },
        ]
      : [{ id: path, content: 'snapshot' }],
}));

it('ignores a clear confirmation for a previous history session', async () => {
  const scope = effectScope();
  const props = reactive({ visible: true, filePath: '/a.md', removeHistory: vi.fn(async () => true) });
  try {
    const history = scope.run(() => useVersionHistory(props))!;
    await vi.waitFor(() => expect(history.versions.value[0]?.id).toBe('/a.md'), { interval: 1 });
    let confirm!: (approved: boolean) => void;
    vi.mocked(ask).mockReturnValueOnce(
      new Promise((resolve) => {
        confirm = resolve;
      }),
    );
    const clearing = history.clearAll();
    expect(ask).toHaveBeenCalledOnce();
    props.filePath = '/b.md';
    await vi.waitFor(() => expect(history.versions.value[0]?.id).toBe('/b.md'), { interval: 1 });
    confirm(true);
    await clearing;
    expect(props.removeHistory).not.toHaveBeenCalled();
    expect(history.activeVersion.value).toBeNull();
  } finally {
    scope.stop();
  }
});

it('only considers snapshots of the open draft when resolving previous versions', async () => {
  const scope = effectScope();
  try {
    const h = scope.run(() =>
      useVersionHistory({ visible: true, filePath: null, draftId: 'x', removeHistory: vi.fn() }),
    )!;
    await vi.waitFor(() => expect(h.versions.value.map((v) => v.id)).toEqual(['latest', 'previous']));
    h.activeId.value = 'latest';
    expect(h.previousVersion.value?.id).toBe('previous');
    h.activeId.value = 'previous';
    expect(h.previousVersion.value).toBeNull();
  } finally {
    scope.stop();
  }
});

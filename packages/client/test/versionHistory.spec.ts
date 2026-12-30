import { effectScope, reactive } from 'vue';
import { ask } from '@tauri-apps/plugin-dialog';
import { expect, it, vi } from 'vitest';
import { useVersionHistory } from '@/components/history/useVersionHistory';

vi.mock('@tauri-apps/plugin-dialog', () => ({ ask: vi.fn() }));
vi.mock('@tauri-apps/plugin-fs', () => ({ readTextFile: async (path: string) => path }));
vi.mock('@/services/localVersions', () => ({
  listVersions: async (path: string) => [{ id: path, content: 'snapshot' }],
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

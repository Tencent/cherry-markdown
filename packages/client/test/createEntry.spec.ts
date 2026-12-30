import { beforeEach, expect, it, vi } from 'vitest';
import { mkdir, writeTextFile } from '@tauri-apps/plugin-fs';
import { createEntry } from '@/services/fileSystem';
import { t } from '@/i18n';

vi.mock('@tauri-apps/plugin-fs', () => ({ mkdir: vi.fn(), writeTextFile: vi.fn() }));
beforeEach(() => vi.resetAllMocks());

it('creates one child under the selected directory', async () => {
  await expect(createEntry('/docs/', ' 新 文件夹 ', 'directory')).resolves.toBe('/docs/新 文件夹');
  expect(mkdir).toHaveBeenCalledWith('/docs/新 文件夹', { recursive: false });
});

it.each(['', '  ', '.', '..', '../a', 'a/b', 'a\\b', '/tmp', 'a\0b'])('rejects invalid names %j', async (name) => {
  await expect(createEntry('/docs', name, 'directory')).rejects.toThrow(t('sidebar.invalidName'));
  await expect(createEntry('/docs', name, 'file')).rejects.toThrow(t('sidebar.invalidName'));
  expect(writeTextFile).not.toHaveBeenCalled();
  expect(mkdir).not.toHaveBeenCalled();
});

it('reports a duplicate without overwriting or reusing an existing folder', async () => {
  vi.mocked(mkdir).mockRejectedValueOnce(new Error('File exists (os error 17)'));
  await expect(createEntry('/docs', 'old', 'directory')).rejects.toThrow(t('sidebar.entryExists'));
});

it.each([
  [' 笔记 ', '笔记.md'],
  ['md', 'md.md'],
  ['v1.2', 'v1.2.md'],
  ['readme.MD', 'readme.MD'],
  ['note.txt', 'note.txt'],
])('creates %s inside the given folder', async (input, name) => {
  const path = '/docs/sub/' + name;
  await expect(createEntry('/docs/sub/', input, 'file')).resolves.toBe(path);
  expect(writeTextFile).toHaveBeenCalledWith(path, '', { createNew: true });
  expect(mkdir).not.toHaveBeenCalled();
});

it('reports an existing file without retrying the write', async () => {
  vi.mocked(writeTextFile).mockRejectedValueOnce(new Error('File exists (os error 17)'));
  await expect(createEntry('/docs', 'old', 'file')).rejects.toThrow(t('sidebar.entryExists'));
  expect(writeTextFile).toHaveBeenCalledTimes(1);
});

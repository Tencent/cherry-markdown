import { listen } from '@tauri-apps/api/event';
import { installFileMenu, type FileCommand } from '../services/fileMenu';

interface FileMenuHandlers {
  canUseFileMenu: () => boolean;
  openDocument: (path: string) => Promise<void>;
  commands: Record<FileCommand, () => Promise<unknown>>;
}

export function useFileMenuEvents({ canUseFileMenu, openDocument, commands }: FileMenuHandlers) {
  let disposed = false;
  const cleanups: Array<() => void | Promise<void>> = [];
  const register = async (pending: Promise<() => void | Promise<void>>) => {
    const remove = await pending;
    if (disposed) await remove();
    else cleanups.push(remove);
  };

  const registerTauriEvents = async () => {
    const results = await Promise.allSettled([
      register(listen<string>('open_file_path', ({ payload }) => void openDocument(payload))),
      register(
        installFileMenu((command) => {
          if (canUseFileMenu()) void commands[command]();
        }),
      ),
    ]);
    for (const result of results) {
      if (result.status === 'rejected') console.warn('[events] Registration failed', result.reason);
    }
  };

  const cleanupAll = async () => {
    disposed = true;
    const results = await Promise.allSettled(cleanups.splice(0).map(async (remove) => remove()));
    for (const result of results) {
      if (result.status === 'rejected') console.warn('[events] Cleanup failed', result.reason);
    }
  };

  return { registerTauriEvents, cleanupAll };
}

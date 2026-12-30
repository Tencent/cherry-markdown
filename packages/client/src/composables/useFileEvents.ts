import { listen } from '@tauri-apps/api/event';
import { installFileShortcuts, type FileCommand } from '@/services/fileShortcuts';

interface FileHandlers {
  canUseFileShortcuts: () => boolean;
  openDocument: (path: string) => Promise<void>;
  commands: Record<FileCommand, () => Promise<unknown>>;
}

export function useFileEvents({ canUseFileShortcuts, openDocument, commands }: FileHandlers) {
  let disposed = false;
  const removeShortcuts = installFileShortcuts((command) => {
    if (canUseFileShortcuts()) void commands[command]();
  });
  let unlisten: (() => void) | undefined;
  const registerTauriEvents = async () => {
    try {
      const remove = await listen<string>('open_file_path', ({ payload }) => void openDocument(payload));
      if (disposed) remove();
      else unlisten = remove;
    } catch (error) {
      console.warn('[events] Registration failed', error);
    }
  };

  const cleanupAll = () => {
    disposed = true;
    removeShortcuts();
    unlisten?.();
  };

  return { registerTauriEvents, cleanupAll };
}

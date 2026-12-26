import { getCurrentWindow } from '@tauri-apps/api/window';
import { useFileStore } from '../../store';

type ClientWindow = Window & {
  checkUnsavedChanges?: () => boolean;
};

interface UseAppWindowLifecycleOptions {
  checkUnsavedChanges: () => boolean;
  prepareClose: () => Promise<boolean>;
}

export function useAppWindowLifecycle({ checkUnsavedChanges, prepareClose }: UseAppWindowLifecycleOptions) {
  const fileStore = useFileStore();
  const appWindow = getCurrentWindow();
  let unlistenCloseRequested: (() => void) | undefined;

  const preventNativeContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  const updateTitle = async (path: string | null, unsaved = false): Promise<void> => {
    let fileName = '';
    if (path) {
      const pathParts = path.split(/[\\/]/);
      fileName = pathParts[pathParts.length - 1].replace(/\.[^.]+$/, '');
    } else if (fileStore.untitledDraft) {
      fileName = fileStore.untitledDraft.name.replace(/\.[^.]+$/, '');
    }
    const unsavedIndicator = unsaved ? '● ' : '';
    const title = fileName ? `${unsavedIndicator}${fileName}` : 'Cherry Markdown';
    await appWindow.setTitle(title);
  };

  let closing = false;
  const mountWindowLifecycle = async (): Promise<void> => {
    (window as ClientWindow).checkUnsavedChanges = checkUnsavedChanges;
    document.addEventListener('contextmenu', preventNativeContextMenu);

    unlistenCloseRequested = await appWindow.onCloseRequested(async (event) => {
      if (closing) {
        event.preventDefault();
        return;
      }
      closing = true;
      try {
        if (await prepareClose()) return;
      } catch (error) {
        console.error('[window] close cancelled', error);
      }
      event.preventDefault();
      closing = false;
    });
  };

  const cleanupWindowLifecycle = (): void => {
    document.removeEventListener('contextmenu', preventNativeContextMenu);
    delete (window as ClientWindow).checkUnsavedChanges;
    unlistenCloseRequested?.();
  };

  return {
    updateTitle,
    mountWindowLifecycle,
    cleanupWindowLifecycle,
  };
}

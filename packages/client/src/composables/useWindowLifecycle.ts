import { watch } from 'vue';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { nativeFileName } from '@/utils/normalizePath';
import { useFileStore } from '@/store';

interface WindowLifecycleOptions {
  prepareClose: () => Promise<boolean>;
}

export function useWindowLifecycle({ prepareClose }: WindowLifecycleOptions) {
  const fileStore = useFileStore();
  const appWindow = getCurrentWindow();
  let unlistenCloseRequested: (() => void) | undefined;

  const preventNativeContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  // 没有 macOS 菜单加速键时，仍通过窗口关闭事件等待快照写入。
  const closeShortcut = (event: KeyboardEvent) => {
    if (!event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.isComposing) return;
    if (!['q', 'w'].includes(event.key.toLowerCase())) return;
    event.preventDefault();
    if (!event.repeat) void appWindow.close();
  };

  let stopTitle: (() => void) | undefined;
  let closing = false;
  const mountWindowLifecycle = async (): Promise<void> => {
    stopTitle = watch(
      () => (fileStore.currentFilePath ? nativeFileName(fileStore.currentFilePath) : fileStore.untitledDraft?.name),
      (name) => {
        void appWindow.setTitle(name || 'Cherry Markdown').catch((error) => console.warn('[title]', error));
      },
      { immediate: true },
    );
    window.addEventListener('keydown', closeShortcut, true);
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
    window.removeEventListener('keydown', closeShortcut, true);
    document.removeEventListener('contextmenu', preventNativeContextMenu);
    stopTitle?.();
    unlistenCloseRequested?.();
  };

  return {
    mountWindowLifecycle,
    cleanupWindowLifecycle,
  };
}

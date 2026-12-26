import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { FILE_COMMANDS, installFileMenu, type FileCommand } from '../../services/fileMenu';
import { TAURI_EVENTS, WINDOW_EVENTS } from '../../constants/events';

// ========== 事件 Detail 类型定义 ==========
export interface OpenFileFromSidebarDetail {
  filePath?: string;
  bumpRecent: boolean;
}

export type OpenFileFromSidebarEvent = CustomEvent<OpenFileFromSidebarDetail>;

type AsyncVoidHandler = () => void | Promise<void>;
type AsyncPathHandler = (filePath: string) => void | Promise<void>;

// ========== Handler 类型定义 ==========
interface TauriHandlers {
  onNewFile: AsyncVoidHandler;
  onOpenFile: AsyncVoidHandler;
  onOpenFilePath: AsyncPathHandler;
  onSave: AsyncVoidHandler;
  onSaveAs: AsyncVoidHandler;
  onToggleToolbar: AsyncVoidHandler;
}

interface AppEventHandlers {
  onOpenFileFromSidebar: (event: OpenFileFromSidebarEvent) => Promise<void> | void;
  canUseFileMenu: () => boolean;
  tauriHandlers: TauriHandlers;
}

export function useAppEvents({ onOpenFileFromSidebar, canUseFileMenu, tauriHandlers }: AppEventHandlers) {
  const unlistenFns: UnlistenFn[] = [];
  const handleOpenFileFromSidebarEvent = (event: Event): void => {
    onOpenFileFromSidebar(event as OpenFileFromSidebarEvent);
  };

  const handlers = {
    [TAURI_EVENTS.NEW_FILE]: tauriHandlers.onNewFile,
    [TAURI_EVENTS.OPEN_FILE]: tauriHandlers.onOpenFile,
    [TAURI_EVENTS.SAVE]: tauriHandlers.onSave,
    [TAURI_EVENTS.SAVE_AS]: tauriHandlers.onSaveAs,
  };
  const dispatch = (command: FileCommand) => {
    if (canUseFileMenu()) void handlers[command]();
  };
  const handleRequestSaveEvent = () => dispatch(TAURI_EVENTS.SAVE);
  let removeMenu: (() => void | Promise<void>) | undefined;

  const registerWindowEvents = (): void => {
    window.addEventListener(WINDOW_EVENTS.OPEN_FILE_FROM_SIDEBAR, handleOpenFileFromSidebarEvent);
    window.addEventListener(WINDOW_EVENTS.REQUEST_SAVE, handleRequestSaveEvent);
  };

  const unregisterWindowEvents = (): void => {
    window.removeEventListener(WINDOW_EVENTS.OPEN_FILE_FROM_SIDEBAR, handleOpenFileFromSidebarEvent);
    window.removeEventListener(WINDOW_EVENTS.REQUEST_SAVE, handleRequestSaveEvent);
  };

  const registerTauriEvents = async (): Promise<void> => {
    const registrations = [
      ...FILE_COMMANDS.map(({ id }) => listen(id, () => dispatch(id))),
      listen<string>(TAURI_EVENTS.OPEN_FILE_PATH, (event) => {
        void tauriHandlers.onOpenFilePath(event.payload);
      }),
      listen(TAURI_EVENTS.TOGGLE_TOOLBAR, () => {
        void tauriHandlers.onToggleToolbar();
      }),
    ];
    const results = await Promise.allSettled(registrations);
    for (const result of results) {
      if (result.status === 'fulfilled') unlistenFns.push(result.value);
      else console.warn('[events] Registration failed', result.reason);
    }
    removeMenu = await installFileMenu(dispatch);
  };

  const cleanupTauri = async (): Promise<void> => {
    // 逐个清理，单个失败不影响其他
    await Promise.all(
      unlistenFns.map(async (fn) => {
        try {
          await fn();
        } catch (error) {
          console.warn('清理 Tauri 事件监听器失败:', error);
        }
      }),
    );
    // 清空数组
    unlistenFns.length = 0;
  };

  const cleanupAll = async (): Promise<void> => {
    unregisterWindowEvents();
    await cleanupTauri();
    await removeMenu?.();
  };

  return {
    registerWindowEvents,
    unregisterWindowEvents,
    registerTauriEvents,
    cleanupAll,
  };
}

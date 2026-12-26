import { invoke, isTauri } from '@tauri-apps/api/core';
import { Menu, MenuItem, PredefinedMenuItem, Submenu } from '@tauri-apps/api/menu';
import { watch } from 'vue';
import { TAURI_EVENTS } from '../constants/events';
import { currentLocale, t } from '../i18n';

export const FILE_COMMANDS = [
  { id: TAURI_EVENTS.NEW_FILE, label: 'menu.new', key: 'N' },
  { id: TAURI_EVENTS.OPEN_FILE, label: 'menu.open', key: 'O' },
  { id: TAURI_EVENTS.SAVE, label: 'menu.save', key: 'S' },
  { id: TAURI_EVENTS.SAVE_AS, label: 'menu.saveAs', key: 'Shift+S' },
] as const;

export type FileCommand = (typeof FILE_COMMANDS)[number]['id'];
type Dispatch = (command: FileCommand) => void;

async function installNativeMenu(dispatch: Dispatch) {
  const menu = await Menu.default();
  // Tauri 的 macOS 和 Windows 默认菜单已有 File，保留原有关闭和退出项。
  let file: Submenu | undefined;
  for (const item of await menu.items()) {
    if (item instanceof Submenu && (await item.text()) === 'File') {
      file = item;
      break;
    }
  }
  const items = await Promise.all(
    FILE_COMMANDS.map(({ id, label, key }) =>
      MenuItem.new({ id, text: t(label), accelerator: `CmdOrCtrl+${key}`, action: () => dispatch(id) }),
    ),
  );
  if (file) {
    await file.setText(t('menu.file'));
    await file.insert([...items, await PredefinedMenuItem.new({ item: 'Separator' })], 0);
  } else {
    file = await Submenu.new({ text: t('menu.file'), items });
    await menu.prepend(file);
  }
  const previous = await menu.setAsAppMenu();
  const stop = watch(currentLocale, async () => {
    await Promise.all([
      file.setText(t('menu.file')),
      ...items.map((item, i) => item.setText(t(FILE_COMMANDS[i].label))),
    ]);
  });
  return async () => {
    stop();
    if (previous) await previous.setAsAppMenu();
  };
}

export function watchTrayLocale() {
  return watch(
    currentLocale,
    () => {
      void invoke('set_tray_quit_label', { label: t('menu.quit') }).catch((error) =>
        console.warn('[menu] Tray label unavailable', error),
      );
    },
    { immediate: true },
  );
}

export async function installFileMenu(dispatch: Dispatch) {
  const stopTray = isTauri() ? watchTrayLocale() : undefined;
  if (stopTray) {
    try {
      const remove = await installNativeMenu(dispatch);
      return () => {
        stopTray();
        return remove();
      };
    } catch (error) {
      console.warn('[menu] Native file menu unavailable', error);
    }
  }
  // 原生加速键与浏览器监听互斥，避免一次按键执行两次文件操作。
  const onKey = (event: KeyboardEvent) => {
    if (event.isComposing || event.altKey || event.ctrlKey === event.metaKey) return;
    const key = (event.shiftKey ? 'Shift+' : '') + event.key.toUpperCase();
    const command = FILE_COMMANDS.find((item) => item.key === key);
    if (!command) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) dispatch(command.id);
  };
  window.addEventListener('keydown', onKey, { capture: true });
  return () => {
    stopTray?.();
    window.removeEventListener('keydown', onKey, { capture: true });
  };
}

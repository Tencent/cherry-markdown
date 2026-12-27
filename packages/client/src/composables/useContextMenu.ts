import { onScopeDispose, ref } from 'vue';

export function useContextMenu() {
  const contextMenu = ref({ visible: false, x: 0, y: 0, path: '' });
  let pending: ReturnType<typeof setTimeout> | undefined;

  const handleGlobalClick = (event: MouseEvent): void => {
    if (!contextMenu.value.visible) return;
    const menuEl = document.querySelector('.context-menu');
    if (menuEl && !menuEl.contains(event.target as Node)) {
      hideContextMenu();
    }
  };

  const hideContextMenu = (): void => {
    clearTimeout(pending);
    contextMenu.value.visible = false;
    document.removeEventListener('click', handleGlobalClick);
  };

  const showContextMenu = (
    event: Pick<MouseEvent, 'clientX' | 'clientY' | 'preventDefault'>,
    { path }: { path: string },
  ): void => {
    event.preventDefault();
    if (contextMenu.value.visible) hideContextMenu();

    contextMenu.value = {
      visible: true,
      x: event.clientX,
      y: event.clientY,
      path,
    };

    pending = setTimeout(() => document.addEventListener('click', handleGlobalClick, { once: true }), 0);
  };

  onScopeDispose(hideContextMenu);
  return {
    contextMenu,
    showContextMenu,
    hideContextMenu,
  };
}

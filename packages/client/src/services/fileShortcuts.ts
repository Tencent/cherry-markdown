const FILE_COMMANDS = [
  { id: 'new_file', key: 'N' },
  { id: 'open_file', key: 'O' },
  { id: 'save', key: 'S' },
  { id: 'save_as', key: 'Shift+S' },
] as const;

export type FileCommand = (typeof FILE_COMMANDS)[number]['id'];
type Dispatch = (command: FileCommand) => void;

export function installFileShortcuts(dispatch: Dispatch) {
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
    window.removeEventListener('keydown', onKey, { capture: true });
  };
}

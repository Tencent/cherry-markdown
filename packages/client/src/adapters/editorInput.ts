// Native editor transactions (AI inserts, review and history) are not typing.
export function isBodyInput(
  event: Pick<Event, 'target' | 'type' | 'isTrusted'> & Partial<Pick<InputEvent, 'data' | 'inputType' | 'isComposing'>>,
) {
  if (!event.isTrusted || !(event.target instanceof Element)) return false;
  if (!event.target.matches('#markdown-editor .cm-content, #milkdown-editor .ProseMirror')) return false;
  if (event.type === 'compositionend') return !!event.data;
  const { inputType, isComposing } = event;
  return (
    event.type === 'input' &&
    !!inputType &&
    !isComposing &&
    ['insertText', 'insertCompositionText', 'insertFromComposition', 'insertReplacementText'].includes(inputType)
  );
}

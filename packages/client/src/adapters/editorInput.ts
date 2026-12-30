// Native editor transactions (AI inserts, review and history) are not typing.
export function isBodyInput(
  event: Pick<Event, 'target' | 'type' | 'isTrusted'> & Partial<Pick<InputEvent, 'data' | 'inputType' | 'isComposing'>>,
  composingTarget?: EventTarget | null,
) {
  if (!(event.target instanceof Element)) return false;
  if (!event.target.matches('#markdown-editor .cm-content, #milkdown-editor .ProseMirror')) return false;
  // Chromium can report an untrusted compositionend after trusted IME input.
  if (event.type === 'compositionend') return !!event.data && (event.isTrusted || event.target === composingTarget);
  const { inputType, isComposing } = event;
  return (
    event.type === 'input' &&
    event.isTrusted &&
    !!inputType &&
    !isComposing &&
    ['insertText', 'insertCompositionText', 'insertFromComposition', 'insertReplacementText'].includes(inputType)
  );
}

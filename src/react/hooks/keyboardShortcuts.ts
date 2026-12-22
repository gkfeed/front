/** A single unmodified key press outside of text entry. */
export function isPlainShortcut(event: KeyboardEvent): boolean {
  return !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
    && !isTextEntryTarget(event.target);
}

function isTextEntryTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (
    target.isContentEditable
    || target instanceof HTMLInputElement
    || target instanceof HTMLTextAreaElement
    || target instanceof HTMLSelectElement
  );
}

// Phones scroll a focused field into view, so a field focused on arrival opened the page halfway down.
// Module-level so the ref stays the same function and React focuses once, on mount.
export const focusWithoutScroll = (field: HTMLElement | null) => field?.focus({ preventScroll: true });

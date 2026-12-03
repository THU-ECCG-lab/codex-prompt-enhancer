// Read committed editor text before any re-render, especially at IME compositionend.
export function commitEditorText(state, element, edit) {
  if (!element || typeof element.value !== 'string' || element.value === state.input) return false;
  edit(state, element.value);
  return true;
}

const lastRendered = new WeakMap();
// Active composition and a committed value awaiting its input event belong to
// the editor. A status-only render must not write unchanged state over either.
export function renderEditorText(element, value, composing = false) {
  if (composing || (lastRendered.has(element) && lastRendered.get(element) === value)) return;
  if (element.value !== value) element.value = value;
  lastRendered.set(element,value);
}

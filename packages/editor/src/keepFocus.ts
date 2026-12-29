/**
 * Spread on a control beside the editor's text that must not take the caret from it:
 * a blur closes a phone's keyboard, drops the selection the writing row's keys act on,
 * and ends writing, taking the row with it.
 */
export const keepFocus = {
  // Both events — Safari still synthesises the mouse one from the touch.
  onPointerDown: (e: React.PointerEvent) => e.preventDefault(),
  onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
};

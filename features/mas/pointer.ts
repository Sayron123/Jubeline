/** The pointer, shared by every mascot on the page. */

/** Last place of the pointer, shared by every mascot on the page. */
export const pointer = { x: 0, y: 0, at: -Infinity };
export function track() {
  const moved = (ev: PointerEvent) => {
    pointer.x = ev.clientX;
    pointer.y = ev.clientY;
    pointer.at = performance.now();
  };
  window.addEventListener("pointermove", moved, { passive: true });
  return () => {
    window.removeEventListener("pointermove", moved);
    pointer.at = -Infinity; // ends a look that is still going on
  };
}
export const ignore = () => () => {};
/** The pointer is read while drawing, so a move must not render the component. */
export const same = () => 0;

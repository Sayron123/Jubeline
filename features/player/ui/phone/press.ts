import type { MouseEvent } from "react";

/** The text field with the focus, when the press is on a button or link outside it. */
function typingIn(ev: MouseEvent) {
  const el = document.activeElement;
  const field = el?.matches("input:not([type=range], [type=checkbox]), textarea") ? (el as HTMLElement) : null;
  return (ev.target as Element).closest("button, a, summary") ? field : null;
}

/**
 * Keeps a tap on its button while a text field has the focus. On a short screen, or above an open keyboard, the bars
 * hide while typing (styles/phone.css). A press takes the focus from the field, so they came back and moved the
 * button away before the finger was up. Now the field keeps the focus until the click is done.
 */
export const steady = {
  onMouseDown(ev: MouseEvent) {
    if (typingIn(ev)) ev.preventDefault();
  },
  onClick(ev: MouseEvent) {
    // Enter in a form also clicks its button, with a detail of 0. The keyboard stays open then.
    if (ev.detail > 0) typingIn(ev)?.blur();
  },
};

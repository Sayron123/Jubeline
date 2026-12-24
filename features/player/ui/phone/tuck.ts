import { useState } from "react";
import { makeTuck } from "../../lib/tuck";

/** The bar's spring in styles/phone.css, and a little more. */
const SPRING = 400;

/**
 * Hides the song bar and brings it back (the rule is in ../../lib/tuck.ts). It writes to the DOM, so a swipe never
 * renders the player.
 *
 * On the layout's outermost element it sets `data-low` (the bar is hidden) and `data-rise` (it is coming back), and on
 * the page `--bar`, the bar's height. The page always reaches down behind the bar and keeps that much room free at its
 * end. So hiding the bar changes no size and no scroll position: styles/phone.css only moves and fades things.
 */
function makeBar() {
  const rule = makeTuck();
  let shell: HTMLElement | null = null;
  let mini: HTMLElement | null = null;
  let grip: HTMLElement | null = null;
  let timer = 0;

  function paint() {
    if (!shell || !mini) return;
    const low = rule.isLow();
    shell.toggleAttribute("data-low", low);
    shell.toggleAttribute("data-rise", !low);
    clearTimeout(timer);
    if (!low) timer = window.setTimeout(() => shell?.removeAttribute("data-rise"), SPRING);
    // What is out of sight can't keep the focus.
    const [gone, here] = low ? [mini, grip] : [grip, mini.querySelector<HTMLElement>("button")];
    const move = !!gone?.contains(document.activeElement);
    mini.inert = low;
    if (move) here?.focus({ preventScroll: true });
  }

  function show() {
    if (rule.show()) paint();
  }

  /** A ref for the box around the bar and its handle. */
  function fit(dock: HTMLElement | null) {
    const page = dock?.parentElement?.querySelector<HTMLElement>(".stack");
    if (!dock || !page) return;
    shell = dock.closest<HTMLElement>(".phone");
    mini = dock.querySelector<HTMLElement>(".ph-mini");
    grip = dock.querySelector<HTMLElement>(".ph-peek");
    const stop = new AbortController();
    const quiet = { passive: true, signal: stop.signal };
    /** Pop-ups are inside the page, but lie over it. */
    const over = (ev: Event) => ev.target instanceof Element && !!ev.target.closest("dialog");

    for (const part of [page, dock]) {
      part.addEventListener(
        "touchstart",
        (ev) => {
          const finger = ev.touches[0];
          // A slider, a text field and a second finger have other jobs.
          if (ev.touches.length > 1 || over(ev) || (ev.target as Element).closest("input, select, textarea")) return rule.end();
          rule.start(finger.clientX, finger.clientY);
        },
        quiet,
      );
      part.addEventListener(
        "touchmove",
        (ev) => {
          // Whichever way the handle is pulled, it is meant to bring the bar back.
          if (grip?.contains(ev.target as Node)) return show();
          const finger = ev.touches[0];
          if (rule.move(finger.clientX, finger.clientY)) paint();
        },
        quiet,
      );
      for (const type of ["touchend", "touchcancel"] as const) part.addEventListener(type, () => rule.end(), quiet);
      part.addEventListener(
        "wheel",
        (ev) => {
          if (ev.ctrlKey || over(ev)) return; // Ctrl zooms
          const unit = ev.deltaMode ? 16 : 1; // some mice count in lines
          if (rule.wheel(ev.deltaX * unit, ev.deltaY * unit)) paint();
        },
        quiet,
      );
    }
    // Scrolling doesn't bubble. The chat scrolls inside the page.
    page.addEventListener(
      "scroll",
      (ev) => {
        const list = ev.target as Element;
        if (rule.scrolled(list, list.scrollTop)) paint();
      },
      { ...quiet, capture: true },
    );
    // Before the focus moves, so the bar's buttons are part of the round again.
    document.addEventListener("keydown", (ev) => ev.key === "Tab" && show(), { capture: true, signal: stop.signal });

    // It has no height where styles/phone.css leaves the bar out, as above an open keyboard.
    const size = new ResizeObserver(() => page.style.setProperty("--bar", dock.offsetHeight + "px"));
    size.observe(dock);

    return () => {
      stop.abort();
      size.disconnect();
      clearTimeout(timer);
      rule.end();
      rule.show();
      page.style.removeProperty("--bar");
      for (const name of ["data-low", "data-rise"]) shell?.removeAttribute(name);
      shell = mini = grip = null;
    };
  }

  return { fit, show };
}

export type Bar = ReturnType<typeof makeBar>;

/** The same bar for as long as the player is on the page. */
export function useBar() {
  const [bar] = useState(makeBar);
  return bar;
}

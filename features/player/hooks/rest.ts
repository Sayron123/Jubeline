/** How long nothing may happen before the controls go away, as on YouTube. */
const WAIT = 3000;
/** The Tab key moves the focus into YouTube's frame right after it is pressed. */
const TABBED = 200;

/**
 * In full screen, hides the controls while a song plays and nobody touches anything. It sets `data-rest` on the box that
 * fills the screen, and styles/full.css does the rest.
 *
 * The page can't see the mouse or a finger on YouTube's frame. What it does see brings the controls back: a key, a press
 * on the video (the frame takes the focus) and the mouse on the strip that stays at the edge. They also come back while
 * the bar has `data-stay`: the song is paused, or there is a message.
 * @param deck - holds the player and the bar with the controls
 * @returns stops it
 */
export function rest(deck: HTMLElement) {
  const stop = new AbortController();
  const { signal } = stop;
  const mouse = matchMedia("(hover: hover)");
  let timer = 0;
  let tabAt = -Infinity;
  /** Somebody uses YouTube's own buttons with the keyboard. Taking the focus away would throw them out. */
  let inside = false;

  function wake() {
    clearTimeout(timer);
    deck.removeAttribute("data-rest");
    if (document.fullscreenElement === deck) timer = window.setTimeout(sleep, WAIT);
  }

  function sleep() {
    const bar = deck.querySelector<HTMLElement>(".full-bar");
    if (!bar || document.fullscreenElement !== deck || "stay" in bar.dataset) return;
    const frame = document.activeElement instanceof HTMLIFrameElement;
    if ((frame && inside) || (mouse.matches && bar.matches(":hover"))) return wake();
    // Only a frame without the focus can take it, which is how the next press on the video is noticed.
    if (frame) bar.focus({ preventScroll: true });
    deck.setAttribute("data-rest", "");
  }

  for (const type of ["pointermove", "pointerdown", "focusin"]) deck.addEventListener(type, wake, { passive: true, signal });
  deck.addEventListener("fullscreenchange", wake, { signal });
  document.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key === "Tab") tabAt = ev.timeStamp;
      wake();
    },
    { capture: true, signal },
  );
  window.addEventListener(
    "blur",
    (ev) => {
      inside = ev.timeStamp - tabAt < TABBED;
      wake();
    },
    { signal },
  );
  const stay = new MutationObserver(wake);
  stay.observe(deck, { subtree: true, attributeFilter: ["data-stay"] });

  return () => {
    stop.abort();
    stay.disconnect();
    clearTimeout(timer);
    deck.removeAttribute("data-rest");
  };
}

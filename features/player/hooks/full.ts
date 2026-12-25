import { useSyncExternalStore } from "react";
import { makeFull } from "../lib/full";
import { rest } from "./rest";

/** The part of the page that holds the player. It fills the screen as it is: YouTube's frame never moves. */
let deck: HTMLElement | null = null;
/** What had the focus before, to give it back. */
let before: Element | null = null;

const on = () => !!document.fullscreenElement;

/** Website on a phone: turns it sideways until full screen ends. The Android app does this itself (FullScreen.java). */
function turn() {
  const { orientation } = screen as { orientation?: ScreenOrientation & { lock?: (to: "landscape") => Promise<void> } };
  if ("phone" in document.documentElement.dataset) orientation?.lock?.("landscape").catch(() => {});
}

const screenful = makeFull({
  on,
  async enter() {
    if (!deck) return;
    before = document.activeElement;
    await deck.requestFullscreen({ navigationUI: "hide" });
    turn();
  },
  leave: () => document.exitFullscreen(),
});

/** The buttons outside are out of sight, so the Tab key goes on from the bar, and back to where it was. */
function focus() {
  if (document.fullscreenElement === deck) deck?.querySelector<HTMLElement>(".full-bar")?.focus({ preventScroll: true });
  else if (!on() && before instanceof HTMLElement && before.isConnected) {
    before.focus({ preventScroll: true });
    before = null;
  }
}

/**
 * Full screen for the player, on the website and in the apps. In the Windows app the window follows by itself
 * (Tauri), and in the Android app FullScreen.java shows it.
 */
export const full = {
  ...screenful,
  /** False where a page can't do it, such as Safari on an iPhone. Then there is no button and no key. */
  can: () => typeof document !== "undefined" && document.fullscreenEnabled === true,
  /** A ref for the element that holds the player. */
  hold(el: HTMLElement | null) {
    deck = el;
    el?.addEventListener("fullscreenchange", focus);
    const stop = el && rest(el);
    return () => {
      stop?.();
      el?.removeEventListener("fullscreenchange", focus);
      deck = null;
    };
  },
};

function watch(tell: () => void) {
  document.addEventListener("fullscreenchange", tell);
  return () => document.removeEventListener("fullscreenchange", tell);
}
const no = () => false;

/** Whether something of the page fills the screen: our player, or YouTube's own full screen. `asked` false: never. */
export const useFull = (asked: boolean) => useSyncExternalStore(watch, asked ? on : no, no);

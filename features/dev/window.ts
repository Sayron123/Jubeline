import { useSyncExternalStore } from "react";
import { desktop, invoke } from "./bridge";

/** The desktop player window as Rust reports it (see report() in desktop/src-tauri/src/main.rs). */
export type WindowState = { maximized: boolean; mini: boolean };

const shut: WindowState = { maximized: false, mini: false };
let now = shut;
const fans = new Set<() => void>();

function set(raw: unknown) {
  const v = raw as Partial<WindowState> | null;
  const next = { maximized: v?.maximized === true, mini: v?.mini === true };
  if (next.maximized === now.maximized && next.mini === now.mini) return;
  now = next;
  for (const fan of fans) fan();
}

const heard = (ev: Event) => set((ev as CustomEvent).detail);

/**
 * Follows the player window: maximized or not (the button, Win+Up, snapping, a double-click on the top bar),
 * and whether it is shrunk to the mini player. Asks once when the first listener arrives, then listens for
 * the `jubeline-window` events Rust sends. Does nothing on the website.
 */
export function subscribeWindow(changed: () => void) {
  if (!desktop()) return () => {};
  fans.add(changed);
  if (fans.size === 1) {
    window.addEventListener("jubeline-window", heard);
    invoke<WindowState>("window_state").then(set, () => {});
  }
  return () => {
    fans.delete(changed);
    if (!fans.size) window.removeEventListener("jubeline-window", heard);
  };
}

export const useWindowState = () => useSyncExternalStore(subscribeWindow, () => now, () => shut);

export const toggleMaximize = () => void invoke("toggle_maximize").catch(() => {});

/** Shrinks the desktop window to the mini player, or grows it back (desktop/src-tauri/src/shrink.rs). */
export const shrink = (on: boolean) => void invoke("shrink", { on }).catch(() => {});

/**
 * Moves the desktop window from a top bar, as a native title bar does: drag with one press, maximize or
 * restore with a double press. Uses mousedown because its `detail` counts the presses. The double press is
 * checked on press, as Tauri's own drag regions do on Windows; macOS does it on release, a known difference.
 */
export function grab(ev: React.MouseEvent, maximize = true) {
  if (ev.button !== 0 || (ev.target as HTMLElement).closest("a,button,input,select,textarea")) return;
  ev.preventDefault();
  if (ev.detail === 2 && maximize) toggleMaximize();
  else if (ev.detail === 1) void invoke("drag").catch(() => {});
}

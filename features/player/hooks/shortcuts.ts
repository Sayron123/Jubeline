import { useCallback, useSyncExternalStore } from "react";
import type { Cfg } from "@/features/settings/cfg";

type Action = keyof Cfg["keys"];

const nothing = () => null;

/**
 * Runs player actions from the keyboard, and in the desktop app from the media keys, the taskbar preview's
 * buttons and Windows' media controls (`jubeline-taskbar`, see ./taskbar.ts).
 */
export function useShortcuts(keys: Cfg["keys"], actions: Record<Action, () => void>) {
  const listen = useCallback(() => {
    function key(ev: KeyboardEvent) {
      if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing || ev.defaultPrevented) return;
      const el = ev.target as HTMLElement;
      const field = el.closest("input,select,textarea,dialog,[data-settings]");
      // The progress bar in full screen keeps the arrows and Space, but the way out still works from it.
      const bar = !!field?.matches(".full-bar input") && ev.key.toLowerCase() === keys.full;
      if (el.isContentEditable || (field && !bar)) return;
      if (ev.key === " " && el.closest("button,a,summary")) return;
      const action = (Object.keys(keys) as Action[]).find((k) => keys[k] === ev.key.toLowerCase());
      if (!action) return;
      ev.preventDefault();
      if (!ev.repeat || action === "up" || action === "down") actions[action]();
    }
    function media(ev: Event) {
      // A media key pressed while Settings records a shortcut must not start the music. A click is meant.
      // On Windows the keys come through the Media Session as "jubeline-taskbar", so both events are stopped.
      // A taskbar or media panel click takes focus from the window, which ends the recording first.
      if (document.querySelector("[data-recording]")) return;
      const action = (ev as CustomEvent<Action>).detail;
      if (["play", "prev", "next"].includes(action)) actions[action]();
    }
    window.addEventListener("keydown", key);
    window.addEventListener("jubeline-media", media);
    window.addEventListener("jubeline-taskbar", media);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("jubeline-media", media);
      window.removeEventListener("jubeline-taskbar", media);
    };
  }, [keys, actions]);
  useSyncExternalStore(listen, nothing, nothing);
}

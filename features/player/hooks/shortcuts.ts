import { useEffect } from "react";
import type { Cfg } from "@/features/settings/cfg";

type Action = keyof Cfg["keys"];

export function useShortcuts(keys: Cfg["keys"], actions: Record<Action, () => void>) {
  useEffect(() => {
    function key(ev: KeyboardEvent) {
      if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing || ev.defaultPrevented) return;
      const el = ev.target as HTMLElement;
      if (el.isContentEditable || el.closest("input,select,textarea,dialog,[data-settings]")) return;
      if (ev.key === " " && el.closest("button,a,summary")) return;
      const action = (Object.keys(keys) as Action[]).find((k) => keys[k] === ev.key.toLowerCase());
      if (!action) return;
      ev.preventDefault();
      if (!ev.repeat || action === "up" || action === "down") actions[action]();
    }
    function media(ev: Event) {
      const action = (ev as CustomEvent<Action>).detail;
      if (["play", "prev", "next"].includes(action)) actions[action]();
    }
    window.addEventListener("keydown", key);
    window.addEventListener("jubeline-media", media);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("jubeline-media", media);
    };
  }, [keys, actions]);
}

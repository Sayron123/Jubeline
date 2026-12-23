import type { Player } from "./players.ts";

type Store = Pick<Storage, "getItem" | "setItem">;
const KEY = "jubeline:asked-pcs";

/** The PCs the pop-up was answered for in this visit, for useSyncExternalStore. A reload is the same visit, a new start is not. */
export function answers(store: () => Store) {
  const watchers = new Set<() => void>();
  let ids: readonly string[] | undefined;

  function get(): readonly string[] {
    if (ids) return ids;
    try {
      const saved: unknown = JSON.parse(store().getItem(KEY) ?? "[]");
      ids = Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
    } catch {
      ids = [];
    }
    return ids;
  }

  return {
    get,
    answer(pcs: Pick<Player, "dev">[]) {
      ids = [...new Set([...get(), ...pcs.map((pc) => pc.dev)])].slice(-50);
      try {
        store().setItem(KEY, JSON.stringify(ids));
      } catch {}
      watchers.forEach((changed) => changed());
    },
    subscribe(changed: () => void) {
      watchers.add(changed);
      return () => watchers.delete(changed);
    },
  };
}

export const visit = answers(() => sessionStorage);

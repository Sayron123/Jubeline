const KEY = "jubeline:device";

const made = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, "0")).join("");

/**
 * A random id for this install, so a phone knows a PC again after a reload. It holds nothing about the person.
 * For useSyncExternalStore.
 */
export function installAddress(store: () => Pick<Storage, "getItem" | "setItem">) {
  const watchers = new Set<() => void>();
  let id = "";

  function save(next: string) {
    id = next;
    try {
      store().setItem(KEY, id);
    } catch {}
  }

  function get(): string {
    if (id) return id;
    try {
      const old = store().getItem(KEY);
      if (old && /^[a-f0-9]{16}$/.test(old)) return (id = old);
    } catch {}
    save(made());
    return id;
  }

  const tell = () => watchers.forEach((changed) => changed());
  /** Another tab got a new one. This tab must not keep answering to the old one. */
  const other = (ev: StorageEvent) => {
    if (ev.key !== KEY || !ev.newValue || ev.newValue === id) return;
    id = "";
    tell();
  };

  return {
    get,
    /** A phone that knew the old id can't find this player anymore, also while its connection is still open. */
    renew() {
      save(made());
      tell();
    },
    subscribe(changed: () => void) {
      watchers.add(changed);
      if (watchers.size === 1) globalThis.addEventListener?.("storage", other as EventListener);
      return () => {
        watchers.delete(changed);
        if (!watchers.size) globalThis.removeEventListener?.("storage", other as EventListener);
      };
    },
  };
}

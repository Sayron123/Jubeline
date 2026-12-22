/**
 * A value loaded from outside React, for useSyncExternalStore. It loads when something first watches it.
 *
 * @param load - gets the last value and returns the next one. It must not reject: return a value that says it failed.
 * @param every - also load again after this many ms while the page is visible. 0 for never.
 */
export function live<T>(load: (last: T | undefined) => Promise<T>, every = 0) {
  const watchers = new Set<() => void>();
  let value: T | undefined;
  let turn = 0; // a newer load, a set() or the last watcher leaving makes older loads count for nothing
  let timer: ReturnType<typeof setInterval> | undefined;

  function set(next: T) {
    turn++;
    value = next;
    watchers.forEach((tell) => tell());
  }

  async function refresh() {
    const mine = ++turn;
    const next = await load(value);
    if (mine === turn) set(next);
  }

  return {
    /** The latest value, or undefined before the first load is done. */
    get: () => value,
    set,
    refresh,
    subscribe(tell: () => void) {
      watchers.add(tell);
      if (watchers.size === 1) {
        void refresh();
        if (every) timer = setInterval(() => document.hidden || void refresh(), every);
      }
      return () => {
        watchers.delete(tell);
        if (watchers.size) return;
        turn++;
        clearInterval(timer);
      };
    },
  };
}

/**
 * Which privacy policy and terms people agreed to. Raise it only when a change is big enough to ask everybody again,
 * not for a small correction of the text.
 */
export const VERSION = "1";
export const KEY = "jubeline:agreed";

/**
 * Remembers that the person agreed to the privacy policy and the terms. YouTube's developer policies (III.A.2) ask for
 * it before anything in the player can be used.
 *
 * @param store - gives the storage. It may throw, as reading `localStorage` does when a browser blocks it. The answer
 *   then counts until the page is closed.
 */
export function makeAgreed(store: () => Pick<Storage, "getItem" | "setItem">) {
  const watchers = new Set<() => void>();
  let now = false;

  return {
    get() {
      if (now) return true;
      try {
        return store().getItem(KEY) === VERSION;
      } catch {
        return false;
      }
    },
    /** Whether the person never agreed to any version here. A newer policy also asks people who know Jubeline. */
    isNew() {
      if (now) return false;
      try {
        return store().getItem(KEY) === null;
      } catch {
        return true;
      }
    },
    agree() {
      now = true;
      try {
        store().setItem(KEY, VERSION);
      } catch {}
      watchers.forEach((tell) => tell());
    },
    subscribe(tell: () => void) {
      watchers.add(tell);
      return () => void watchers.delete(tell);
    },
  };
}

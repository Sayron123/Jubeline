import { KEY, readKinds } from "./find.ts";
import { KINDS } from "./kinds.ts";

/** How many kinds the first question asks for. Fewer give a page with little on it. */
export const ENOUGH = 3;

/**
 * The kinds somebody likes. The first question (features/welcome) and the "Find a video" page both change them.
 *
 * @param store - gives the storage. It may throw, as reading `localStorage` does when a browser blocks it. The choice
 *   then holds until the page is closed.
 */
export function makeChosen(store: () => Pick<Storage, "getItem" | "setItem">) {
  const watchers = new Set<() => void>();
  let now: string[] | undefined;

  function get(): string[] {
    if (now) return now;
    try {
      return (now = readKinds(store().getItem(KEY)));
    } catch {
      return (now = []);
    }
  }

  return {
    get,
    /** Reads what is chosen now, not what was last drawn, so two quick presses both count. */
    toggle(id: string) {
      const had = get();
      now = had.includes(id) ? had.filter((k) => k !== id) : [...had, id];
      try {
        store().setItem(KEY, JSON.stringify(now));
      } catch {}
      watchers.forEach((tell) => tell());
    },
    subscribe(tell: () => void) {
      watchers.add(tell);
      return () => void watchers.delete(tell);
    },
  };
}

/** What the dropdown's button says: the question, or the first two kinds and how many more. */
export function chosenLabel(chosen: readonly string[]): string {
  const names = KINDS.filter((k) => chosen.includes(k.id)).map((k) => k.name);
  if (!names.length) return "What do you like?";
  return names.slice(0, 2).join(", ") + (names.length > 2 ? ` +${names.length - 2}` : "");
}

export const enough = (chosen: readonly string[]) => chosen.length >= ENOUGH;

/** How far somebody is with the first question. */
export function pickedLine({ length }: readonly string[]): string {
  if (!length) return `Pick at least ${ENOUGH}`;
  return length < ENOUGH ? `${length} of ${ENOUGH} picked` : `${length} picked`;
}

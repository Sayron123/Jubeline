/** A pairing code this player made, and what became of it. */
export type Shown = {
  code: string;
  expiresAt: number;
  /** The session that made it. After signing in or out it is of no use. */
  owner: string;
  /**
   * open: on screen. closed: put away by the person, but a phone may still use it. claimed: the database says a
   * phone used it. joined: that phone also reached this player.
   */
  step: "open" | "closed" | "claimed" | "joined";
};

/** Keeps the last code this player made, for useSyncExternalStore. A code works once, so a used one is never shown again. */
export function codeOnScreen() {
  const watchers = new Set<() => void>();
  let now: Shown | null = null;

  function move(code: string, from: Shown["step"][], step: Shown["step"]) {
    if (now?.code !== code || !from.includes(now.step)) return;
    now = { ...now, step };
    watchers.forEach((changed) => changed());
  }

  return {
    get: () => now,
    /** The last code, or "". A phone that used it asks which player made it, also after it was put away. */
    code: () => now?.code ?? "",
    show(next: Omit<Shown, "step">) {
      now = { ...next, step: "open" };
      watchers.forEach((changed) => changed());
    },
    close: (code: string) => move(code, ["open"], "closed"),
    claimed: (code: string) => move(code, ["open"], "claimed"),
    joined: (code: string) => move(code, ["open", "closed", "claimed"], "joined"),
    subscribe(changed: () => void) {
      watchers.add(changed);
      return () => watchers.delete(changed);
    },
  };
}

export const shown = codeOnScreen();

export type Shown = {
  code: string;
  expiresAt: number;
  owner: string;
  step: "open" | "dismissed" | "usedInDatabase" | "phoneConnected";
};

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
    /** The last code, or "". A phone that used it asks which player made it. */
    code: () => now?.code ?? "",
    show(next: Omit<Shown, "step">) {
      now = { ...next, step: "open" };
      watchers.forEach((changed) => changed());
    },
    dismiss: (code: string) => move(code, ["open"], "dismissed"),
    usedInDatabase: (code: string) => move(code, ["open"], "usedInDatabase"),
    phoneConnected: (code: string) => move(code, ["open", "dismissed", "usedInDatabase"], "phoneConnected"),
    subscribe(changed: () => void) {
      watchers.add(changed);
      return () => watchers.delete(changed);
    },
  };
}

export const shown = codeOnScreen();

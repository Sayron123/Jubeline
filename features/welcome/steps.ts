/* What new people are asked once, after they agreed: what they like, then to sign in. No browser code, so it can be
 * tested. ./welcome.tsx draws it. */

export type Step = "kinds" | "sign-in";

/** Where the step is kept. Nothing is saved for people who are done, and for those who agreed before this was built. */
export const KEY = "jubeline:welcome";

const read = (raw: string | null): Step | null => (raw === "kinds" || raw === "sign-in" ? raw : null);

/**
 * Remembers the step, so that a reload goes on where the person was.
 *
 * @param store - gives the storage. It may throw, as reading `localStorage` does when a browser blocks it. The step
 *   then counts until the page is closed.
 */
export function makeSteps(store: () => Pick<Storage, "getItem" | "setItem" | "removeItem">) {
  const watchers = new Set<() => void>();
  /** Only what could not be saved. */
  let held: { step: Step | null } | null = null;

  return {
    get(): Step | null {
      if (held) return held.step;
      try {
        return read(store().getItem(KEY));
      } catch {
        return null;
      }
    },
    /** @param step - null when the person is done */
    go(step: Step | null) {
      held = null;
      try {
        if (step) store().setItem(KEY, step);
        else store().removeItem(KEY);
      } catch {
        held = { step };
      }
      watchers.forEach((tell) => tell());
    },
    subscribe(tell: () => void) {
      watchers.add(tell);
      return () => void watchers.delete(tell);
    },
  };
}

export type Who = {
  signedIn: boolean;
  /** Whether this copy of Jubeline has sign-in at all. */
  configured: boolean;
  /** The person came from a link to choose a new password. */
  recovering: boolean;
};

/** The step to show. Nobody is asked to sign in twice, and nothing stands before a new password. */
export function stepFor(saved: Step | null, { signedIn, configured, recovering }: Who): Step | null {
  if (recovering || (saved === "sign-in" && (signedIn || !configured))) return null;
  return saved;
}

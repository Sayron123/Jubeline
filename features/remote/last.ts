import type { Want } from "./players.ts";

/** The PC this phone controls: chosen from a list, or paired with a code. */
export type Last = {
  /** The session that chose it. Another account on this phone starts over. */
  me: string;
  /** Whose channel the PC is on. */
  owner: string;
  want: Want | null;
  /** The code that was just used, until the PC that made it is known. Never stored. */
  code: string;
  /** Chosen since the app started. */
  fresh: boolean;
  /** Counts choices, so choosing again starts the remote over. */
  turn: number;
};

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const KEY = "jubeline:remote";

function read(store: Store): Last | null {
  try {
    const { me, owner, want } = JSON.parse(store.getItem(KEY) ?? "null") ?? {};
    if (typeof me !== "string" || typeof owner !== "string" || typeof want?.key !== "string" || typeof want.dev !== "string") return null;
    return { me, owner, want: { key: want.key, dev: want.dev }, code: "", fresh: false, turn: 0 };
  } catch {
    return null;
  }
}

/** Remembers the chosen PC on this phone, for useSyncExternalStore. */
export function lastPc(store: () => Store) {
  const watchers = new Set<() => void>();
  let last: Last | null | undefined;
  let turn = 0;

  function set(next: Last | null) {
    last = next;
    try {
      if (next?.want) store().setItem(KEY, JSON.stringify({ me: next.me, owner: next.owner, want: next.want }));
      else store().removeItem(KEY);
    } catch {}
    watchers.forEach((changed) => changed());
  }
  function get() {
    if (last === undefined) {
      try {
        last = read(store());
      } catch {
        last = null;
      }
    }
    return last;
  }

  return {
    get,
    /** A new choice by the person: a PC from a list (`want`) or by a code. */
    choose: (me: string, owner: string, { want = null, code = "" }: { want?: Want | null; code?: string }) =>
      set({ me, owner, want, code, fresh: true, turn: ++turn }),
    /** Notes which player the remote ended up with. */
    keep(me: string, owner: string, want: Want) {
      const now = get();
      const same = now?.me === me && now.owner === owner;
      set({ me, owner, want, code: "", fresh: !!same && now.fresh, turn: now?.turn ?? 0 });
    },
    clear: () => set(null),
    subscribe(changed: () => void) {
      watchers.add(changed);
      return () => watchers.delete(changed);
    },
  };
}

/**
 * Whose player the remote opens.
 *
 * @param me - this phone's session
 * @param guest - that session has no account, so it has no player of its own
 * @param paired - the owner this phone is paired with in the database
 */
export function ownerOf(last: Last | null, { me, guest, paired }: { me: string | undefined; guest: boolean; paired: string | null }): string | null {
  if (!me) return null;
  const mine = guest ? null : me;
  if (last?.me === me && (last.owner === mine || last.owner === paired || last.fresh)) return last.owner;
  // Pairing was a later choice than signing in.
  return paired ?? mine;
}

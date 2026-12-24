/*
 * The shortcuts under the Android app's icon: hold the icon, and a small menu offers these places. No browser code, so
 * it can be tested. ../hooks/jump.ts connects it to JumpPlugin.java.
 */

/** The places a shortcut can open. The same words are in JumpPlugin.java and in res/xml/shortcuts.xml. */
export const PLACES = ["search", "likes", "queue", "puff"] as const;
export type Place = (typeof PLACES)[number];

/** An event of JumpPlugin.java, or null when it names no place. */
export function placeOf(raw: unknown): Place | null {
  const { to } = (raw ?? {}) as { to?: unknown };
  return PLACES.find((place) => place === to) ?? null;
}

/** What is needed of the page. */
export type Host = {
  /**
   * `here`: the player is on the page and in sight. `away`: another screen is, which can be left for the player.
   * `wait`: not now, for example in the floating window, while the app starts, or during sign-in.
   */
  where: () => "here" | "away" | "wait";
  open: (to: Place) => void;
  /** Goes to the player's screen. */
  leave: () => void;
  /** Runs a function in a task of its own. By then a player that has just come knows its steps for Back. */
  after: (run: () => void) => void;
};

/** Keeps the last place asked for until the player can show it, and shows it once. */
export function makeJump(host: Host) {
  let asked: Place | null = null;

  /** Something changed: the player came, or the app is in sight again. */
  function look() {
    if (!asked) return;
    const where = host.where();
    if (where === "away") host.leave();
    if (where !== "here") return;
    host.after(() => {
      if (!asked || host.where() !== "here") return;
      const to = asked;
      asked = null;
      host.open(to);
    });
  }

  return {
    look,
    ask(raw: unknown) {
      asked = placeOf(raw) ?? asked;
      look();
    },
  };
}

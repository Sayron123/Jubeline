/** What the sync status shows. "none" is the moment before anything is known. */
export type Look = "busy" | "done" | "device" | "trouble" | "none";

/** `fresh`: the check mark has just landed and still has to draw itself. */
export type Shown = { look: Look; text: string; fresh: boolean };

/**
 * How long "syncing" stays on screen after sync finished. Settings sync again after every change, so a
 * slider drag would otherwise flip between the two states. It also lets a very fast sync be seen.
 */
export const HOLD_MS = 700;

/** Finishing is the only change that waits. Everything else shows at once. */
export const holds = (shown: Shown, next: Look) => shown.look === "busy" && next === "done";

/** What to show for a new status. While it holds, the old one stays. */
export function follow(shown: Shown, look: Look, text: string): Shown {
  if (holds(shown, look) || (shown.look === look && shown.text === text)) return shown;
  return { look, text, fresh: false };
}

/** The wait is over. Only here does the check mark draw, so opening an already synced screen is still. */
export const land = (text: string): Shown => ({ look: "done", text, fresh: true });

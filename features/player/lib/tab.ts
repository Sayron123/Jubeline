/**
 * The website's rule for a hidden tab. YouTube does not allow playing from a player that is not shown in the tab being
 * viewed (Developer Policies III.I.9), so a song pauses while the tab is hidden and goes on when it is shown again:
 *
 * 1. The tab is hidden while a song plays or loads: the song pauses.
 * 2. The tab is shown again: the song goes on, but only if this rule paused it.
 * 3. A song starts while the tab is hidden, from a media key or a player that was still loading: it pauses at once.
 * 4. Someone asks for music while the tab is hidden, from the pop-out mini player, a linked phone or Puff: it waits,
 *    and starts once the tab is shown.
 *
 * The desktop app (away.ts) and the Android app (float.ts) have rules of their own, as they can keep the video on
 * screen. The hook that runs this one is features/player/hooks/tab.ts.
 */

/**
 * What happened.
 * - `hidden` / `shown`: the tab went out of sight or came back.
 * - `sound`: the player started playing or loading, for any reason.
 * - `play`: someone asked for music.
 */
export type Happened = "hidden" | "shown" | "sound" | "play";

export type Now = {
  /** The tab is hidden. */
  hidden: boolean;
  /** A song plays or loads, read live. */
  sounding: boolean;
  /** This rule keeps a song waiting for the tab. */
  held: boolean;
};

/**
 * Decides what happens when the tab or the music changes.
 * @returns the step to take, and the new `held`. `wait`: don't start the song now, and bring the tab forward if the
 *   browser allows it.
 */
export function decide(what: Happened, { hidden, sounding, held }: Now) {
  if (!hidden) return { step: what === "shown" && held ? "resume" : "none", held: false } as const;
  if (what === "play") return { step: "wait", held: true } as const;
  return sounding ? ({ step: "pause", held: true } as const) : ({ step: "none", held } as const);
}

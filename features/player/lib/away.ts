/**
 * The desktop app's rule for a hidden window. YouTube does not allow playing from a player that is not on
 * screen (Developer Policies III.I.9), so music never plays while the window is minimized:
 *
 * 1. The Minimize button, while a song plays: the window turns into the mini player instead.
 * 2. Windows minimizes the full player while a song plays: it comes back as the mini player.
 * 3. Windows minimizes the mini player while a song plays: the song pauses, and goes on when the window comes
 *    back, but only if this rule paused it.
 * 4. A song starts while the window is minimized: the mini player comes back on screen.
 * 5. Nothing plays: minimizing works as usual.
 *
 * The page decides, because only it knows whether a song plays, loads or is between two songs. Rust does the
 * window part (desktop/src-tauri/src/shrink.rs). The hook that runs this is features/player/hooks/away.ts.
 */

/**
 * What happened.
 * - `minimize`: the Minimize button was pressed.
 * - `hidden` / `shown`: the window was minimized or came back (the `jubeline-hidden` event, sent only on a change).
 * - `play`: the user asked for music: Start, a song, Next or Previous, from any button, key, remote or Puff.
 * - `sound`: the player started playing or loading, for any reason (also after a rebuild).
 */
export type Happened = "minimize" | "hidden" | "shown" | "play" | "sound";

/** What to do. `mini`: make the window the mini player and put it on screen, without taking focus. */
export type Step = "mini" | "minimize" | "pause" | "resume" | "none";

export type Now = {
  /** The window is minimized. */
  hidden: boolean;
  /** The window is the mini player. */
  small: boolean;
  /** A song plays, loads, or the queue is moving to the next song. */
  sounding: boolean;
  /** This rule paused the song when the mini player was minimized (rule 3), and has not given it back yet. */
  held: boolean;
};

/**
 * Decides what happens when the window or the music changes.
 * @param what - the event
 * @param now - the state at that moment; `sounding` must be read live, not from the last render
 * @returns the step to take, and the new `held`
 */
export function decide(what: Happened, now: Now): { step: Step; held: boolean } {
  const { hidden, small, sounding, held } = now;
  switch (what) {
    case "minimize":
      return { step: sounding && !small ? "mini" : "minimize", held };
    case "hidden":
      if (!sounding) return { step: "none", held };
      return small ? { step: "pause", held: true } : { step: "mini", held };
    case "shown":
      return held ? { step: "resume", held: false } : { step: "none", held };
    case "play":
      // The user's own choice wins over a pause this rule made, so coming back later does not start it twice.
      return { step: hidden ? "mini" : "none", held: false };
    case "sound":
      // A song that kept loading after rule 3 paused it is paused again, not put on screen.
      if (!hidden) return { step: "none", held };
      return { step: held ? "pause" : "mini", held };
  }
}

/** YT.PlayerState values that count as sounding. Same numbers as YT_STATE in iframe.ts. */
const PLAYING = 1;
const BUFFERING = 3;

/**
 * Whether music counts as playing for the rule.
 * @param state - the YouTube player's state now, or null while there is no player (it is being made)
 * @param loading - a song was asked to play and has not yet reported playing or paused
 */
export const isSounding = (state: number | null, loading: boolean) =>
  state === PLAYING || state === BUFFERING || loading;

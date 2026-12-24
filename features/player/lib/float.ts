/*
 * The Android app's floating window and its music notification. No browser code, so it can be tested. ../hooks/float.ts
 * connects it to SongPlugin.java.
 *
 * YouTube does not allow playing from a player that is not on screen (Developer Policies III.I.9). So music plays only
 * while the app or its floating window shows the video, and nothing outside the app can start a song nobody sees:
 *
 * 1. Going to the home screen while a song plays: Android turns the app into a floating window, and the song goes on.
 * 2. The video is out of sight (window closed, screen off, no floating window on this phone): the song pauses. It stays
 *    paused, so that unlocking the phone hours later never starts music by itself.
 * 3. The floating window is pushed half off the screen: the song pauses, and goes on when the window is back.
 * 4. A song starts while the video is out of sight, for example from a linked PC: it pauses at once.
 * 5. A button in the notification: while the video is in sight it does its work there. Otherwise Android opens the app
 *    first, and the button does its work once the video is in sight.
 */

/** Where the video is. `edge`: in the floating window, but pushed partly off the screen. */
export type Seen = "app" | "float" | "edge" | "hidden";

/** An event of SongPlugin.java, or null when it is not one. */
export function seenOf(raw: unknown): Seen | null {
  const { at } = (raw ?? {}) as { at?: unknown };
  return at === "app" || at === "float" || at === "edge" || at === "hidden" ? at : null;
}

/** Whether a song may play there. */
export const mayPlay = (seen: Seen) => seen === "app" || seen === "float";

/**
 * Decides whether the song pauses or goes on, after the video moved or the player started playing or loading.
 * @param sounding - a song plays or loads, read live
 * @param held - rule 3 paused the song and has not given it back yet
 */
export function decide(seen: Seen, { sounding, held }: { sounding: boolean; held: boolean }) {
  if (!mayPlay(seen)) return { step: sounding ? "pause" : "none", held: seen === "edge" && (sounding || held) } as const;
  return { step: held && !sounding ? "resume" : "none", held: false } as const;
}

export type Press = "play" | "pause" | "prev" | "next";
/** @property open - the press opened the app, so it waits until the video is in sight */
export type Pressed = { what: Press; open: boolean };

export function pressOf(raw: unknown): Pressed | null {
  const { what, open } = (raw ?? {}) as { what?: unknown; open?: unknown };
  return what === "play" || what === "pause" || what === "prev" || what === "next" ? { what, open: open === true } : null;
}

/**
 * What to do with a button of the notification, the floating window or a headset.
 * @param ready - the queue is loaded and the player can take a song
 */
export function answer(press: Pressed, { seen, ready, sounding }: { seen: Seen; ready: boolean; sounding: boolean }) {
  if (!mayPlay(seen) || !ready) return press.open ? "wait" : "ignore";
  if (press.what === "play" && sounding) return "ignore";
  return press.what;
}

/**
 * The floating window starts at 288 by 240 (the smallest size in AndroidManifest.xml and the shape in Floating.java) and
 * people can make it larger. No other window of the app is this small: the narrowest phones are 320 wide.
 */
const SMALL = { width: 319, height: 266 };

/**
 * Whether the page shows only the video. Android can resize the window a moment before or after it says that it floats,
 * so a window this small counts already: the video never has to share it with the page, not for one frame.
 * @param was - it did until now, which stays so while nothing is in sight
 * @param video - the page has a YouTube player
 */
export function onlyVideo(seen: Seen, was: boolean, page: { width: number; height: number }, video: boolean): boolean {
  if (seen === "float" || seen === "edge") return true;
  if (seen === "hidden") return was;
  return video && page.width <= SMALL.width && page.height <= SMALL.height;
}

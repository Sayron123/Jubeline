/*
 * How the YouTube player looks, and how to rebuild it without losing the song.
 *
 * YouTube reads `controls` and `cc_load_policy` only when a player is made, so changing either one means a new
 * player. The old one is destroyed, the new one starts at the same second. Its documented parameters:
 * https://developers.google.com/youtube/player_parameters
 */

/** What the person picked. Both start off: our own buttons, no forced captions. */
export type Look = { captions: boolean; controls: boolean };

export const PLAIN: Look = { captions: false, controls: false };

/** YT.PlayerState values that this file reads. Same numbers as YT_STATE in iframe.ts. */
const PLAYING = 1;
const PAUSED = 2;
const CUED = 5;
const ENDED = 0;

/**
 * The player parameters for a look.
 * @param origin - this page's origin, which YouTube uses to check where API messages come from
 * @returns the `playerVars` for `new YT.Player`. `cc_load_policy` is left out when captions are off, because
 *   YouTube documents only the value 1; leaving it out keeps the viewer's own YouTube caption choice.
 */
export function playerVars(look: Look, origin: string): Record<string, string | number> {
  return {
    playsinline: 1,
    rel: 0,
    controls: look.controls ? 1 : 0,
    ...(look.captions && { cc_load_policy: 1 }),
    origin,
  };
}

/**
 * The query string for /embed.html, which builds the player for the macOS and iOS apps.
 * Only "0" and "1" are ever sent, and embed.html accepts nothing else.
 */
export function embedQuery(look: Look): string {
  return `?controls=${look.controls ? 1 : 0}&cc=${look.captions ? 1 : 0}`;
}

/** Where a rebuilt player picks the song up again. */
export type Resume = { id: string; at: number; play: boolean };

/**
 * Notes where the song is, just before the player is destroyed.
 * @param id - the video the player has, or null when it has none
 * @param state - YT.PlayerState now. A song that is still loading counts as playing, because it was asked to play.
 * @param time - getCurrentTime() now
 * @param kept - the note from a rebuild that has not finished yet: the new player has not played or paused
 *   the song. Until then it has no time to read, or reports 0 while it loads or sits cued, so a second quick
 *   press keeps the first press's note.
 * @returns the note, or null when there is no song to pick up
 */
export function resumeAt(id: string | null, state: number | null, time: number, kept: Resume | null): Resume | null {
  if (!id) return null;
  if (kept?.id === id && state !== PLAYING && state !== PAUSED) return kept;
  if (state === null) return null;
  return {
    id,
    at: Number.isFinite(time) && time > 0 ? time : 0,
    play: state !== PAUSED && state !== CUED && state !== ENDED,
  };
}

/** How a new player should start the song it was given. */
export type Start =
  | { how: "load"; arg: string | { videoId: string; startSeconds: number } }
  | { how: "cue"; arg: { videoId: string; startSeconds: number } };

/**
 * Picks the call for a player that just became ready.
 * @param id - the song the page wants now
 * @param note - the note taken before a rebuild. It is used only for the same song: if the person picked
 *   another song while the player was being rebuilt, that song starts from the beginning.
 * @returns `cue` for a paused song (it stays paused at the same second), otherwise `load`
 */
export function startFor(id: string, note: Resume | null): Start {
  if (!note || note.id !== id) return { how: "load", arg: id };
  const arg = { videoId: id, startSeconds: note.at };
  return note.play ? { how: "load", arg } : { how: "cue", arg };
}

/** The song's YouTube page, for Share. Video ids are 11 characters of [A-Za-z0-9_-]; anything else gives null. */
export function watchUrl(id: string): string | null {
  return /^[\w-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}

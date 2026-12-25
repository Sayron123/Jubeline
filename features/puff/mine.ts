import type { HistoryItem, Like, Plist, Track } from "@/shared/lib/types";
import { parseTrack } from "../remote/protocol.ts";

/*
 * The person's own songs, for Puff. The app sends them along only when the message is about them, and the AI
 * gets only the list it asks for with the my_music tool. No browser code, because the server reads them too.
 */

export type Library = { likes: Track[]; history: Track[]; playlists: List[] };
/** `cut`: the playlist has songs, but none of them fit into the request. */
type List = { name: string; tracks: Track[]; cut?: true };

/** Songs per list. More would slow the answer down and use up the free AI tokens. */
export const LIST_MAX = 100;
/** Songs in all playlists together, and how many playlists. Keeps the request small. */
const PLAYLIST_SONGS_MAX = 300;
const PLAYLISTS_MAX = 30;

const CLEAR = /\b(likes|liked|history|library|favou?rites?|paborito\w*|playlists?)\b/i;
/** "Turn my music down" is about the player, not about which songs are theirs. */
const CONTROL = /\b(turn|volume|louder|quieter|softer|pause|stop|resume|skip|mute|unmute|hinaan|lakasan|ihinto|itigil)\b/i;
const MINE =
  /\b(likes|liked|history|library|favou?rites?|paborito\w*)\b|\bmy\b.*\b(songs?|music|playlists?|mix|saved|tracks?|lists?)\b|\b(songs?|music|kanta\w*|playlists?)\b.*\b(ko|akin)\b|\bi('ve| have)? (played|saved|listened|listen|heard|own)\b/i;

/** Whether a message is about the person's own songs: "my likes", "songs I played", or a playlist by its name. */
export function aboutMine(msg: string, names: string[] = []): boolean {
  return (MINE.test(msg) && (CLEAR.test(msg) || !CONTROL.test(msg))) || names.some((name) => named(msg, name));
}

/** Whether the message says this playlist's name together with the word "playlist". */
function named(msg: string, name: string): boolean {
  const n = name.trim().toLowerCase();
  return n.length > 1 && /playlist/i.test(msg) && msg.toLowerCase().includes(n);
}

function only(tracks: Track[], max: number): Track[] {
  const seen = new Set<string>();
  return tracks.filter((t) => !seen.has(t.id) && seen.add(t.id)).slice(0, max);
}

/** Cuts playlists to the limits. Names longer than the app allows are cut too. */
function fit(lists: List[]): List[] {
  let left = PLAYLIST_SONGS_MAX;
  return lists.slice(0, PLAYLISTS_MAX).map(({ name, tracks, cut }) => {
    const kept = only(tracks, Math.min(LIST_MAX, left));
    left -= kept.length;
    return { name: name.slice(0, 80), tracks: kept, ...((cut || tracks.length > 0) && !kept.length && { cut: true as const }) };
  });
}

/**
 * Newest first. Playlists named in the message come first, so the limits never cut them.
 * @param msg - empty in voice chat. There the lists stay in the app until Puff asks for one, so all playlists are kept.
 */
export function library(msg: string, likes: Like[], plays: HistoryItem[], lists: Plist[]): Library {
  const live = lists.filter((l) => !l.deleted);
  const said = live.filter((l) => msg.toLowerCase().includes(l.name.trim().toLowerCase()));
  return {
    likes: only(likes.filter((l) => l.liked).sort((a, b) => b.updatedAt - a.updatedAt).map((l) => l.track), LIST_MAX),
    history: only([...plays].sort((a, b) => b.at - a.at).map((p) => p.track), LIST_MAX),
    playlists: msg ? fit([...said, ...live.filter((l) => !said.includes(l))]) : live.map((l) => ({ name: l.name, tracks: only(l.tracks, LIST_MAX) })),
  };
}

/** Checks the lists on the server. They are untrusted: every song is read again, and the limits hold. */
export function readLibrary(raw: unknown): Library | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const songs = (v: unknown) => only((Array.isArray(v) ? v : []).slice(0, LIST_MAX).flatMap((t) => parseTrack(t) ?? []), LIST_MAX);
  const lists = (Array.isArray(r.playlists) ? r.playlists : []).slice(0, PLAYLISTS_MAX).flatMap((v) => {
    const l = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return typeof l.name === "string" && l.name.trim() ? [{ name: l.name.trim(), tracks: songs(l.tracks), ...(l.cut === true && { cut: true as const }) }] : [];
  });
  return { likes: songs(r.likes), history: songs(r.history), playlists: fit(lists) };
}

export type Found = { songs: Track[] } | { error: string; playlists?: string[] };

const EMPTY = "is empty. Say so plainly. Do not search instead unless the user asks.";

/** Answers the my_music tool. */
export function lookUp(lib: Library | undefined, from: string, name: string): Found {
  if (!lib) return { error: "Their songs are not here. Ask the user to say which: my likes, my history or a playlist by name." };
  if (from === "likes") return lib.likes.length ? { songs: lib.likes } : { error: `Likes ${EMPTY}` };
  if (from === "history") return lib.history.length ? { songs: lib.history } : { error: `History ${EMPTY}` };
  if (from !== "playlist") return { error: "Use likes, history or playlist." };
  const want = name.toLowerCase();
  const list =
    lib.playlists.find((l) => l.name.toLowerCase() === want) ??
    (want ? lib.playlists.find((l) => l.name.toLowerCase().includes(want)) : undefined);
  if (!list) return { error: "No playlist with that name. These are theirs.", playlists: lib.playlists.map((l) => l.name) };
  if (list.cut) return { error: `"${list.name}" has songs, but they were not sent this time. Ask the user to say the playlist's name in their message.` };
  return list.tracks.length ? { songs: list.tracks } : { error: `The playlist ${EMPTY}` };
}

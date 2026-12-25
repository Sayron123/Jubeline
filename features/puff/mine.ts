import type { HistoryItem, Like, Plist, Track } from "@/shared/lib/types";
import { parseTrack } from "../remote/protocol.ts";

/*
 * The person's own songs, for Puff. The app sends them along only when the message is about them, and the AI
 * gets only the list it asks for with the my_music tool. No browser code, because the server reads them too.
 */

export type Library = { likes: Track[]; history: Track[]; playlists: { name: string; tracks: Track[] }[] };

/** Songs per list. More would slow the answer down and use up the free AI tokens. */
export const LIST_MAX = 100;
/** Songs in all playlists together, and how many playlists. Keeps the request small. */
const PLAYLIST_SONGS_MAX = 300;
const PLAYLISTS_MAX = 30;

const MINE =
  /\b(likes|liked|history|library|favou?rites?|paborito\w*)\b|\bmy\b.*\b(songs?|music|playlists?|mix|saved|tracks?|lists?)\b|\b(songs?|music|kanta\w*|playlists?)\b.*\b(ko|akin)\b|\bi('ve| have)? (played|saved|listened|listen|heard|own)\b/i;

/** Whether a message is about the person's own songs: "my likes", "songs I played", or a playlist by its name. */
export function aboutMine(msg: string, names: string[] = []): boolean {
  return MINE.test(msg) || names.some((name) => named(msg, name));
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
function fit(lists: { name: string; tracks: Track[] }[]): Library["playlists"] {
  let left = PLAYLIST_SONGS_MAX;
  return lists.slice(0, PLAYLISTS_MAX).map(({ name, tracks }) => {
    const kept = only(tracks, Math.min(LIST_MAX, left));
    left -= kept.length;
    return { name: name.slice(0, 80), tracks: kept };
  });
}

/** Newest first. Playlists named in the message come first, so the limits never cut them. */
export function library(msg: string, likes: Like[], plays: HistoryItem[], lists: Plist[]): Library {
  const live = lists.filter((l) => !l.deleted);
  const said = live.filter((l) => msg.toLowerCase().includes(l.name.trim().toLowerCase()));
  return {
    likes: only(likes.filter((l) => l.liked).sort((a, b) => b.updatedAt - a.updatedAt).map((l) => l.track), LIST_MAX),
    history: only([...plays].sort((a, b) => b.at - a.at).map((p) => p.track), LIST_MAX),
    playlists: fit([...said, ...live.filter((l) => !said.includes(l))]),
  };
}

/** Checks the lists on the server. They are untrusted: every song is read again, and the limits hold. */
export function readLibrary(raw: unknown): Library | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const songs = (v: unknown) => only((Array.isArray(v) ? v : []).slice(0, LIST_MAX).flatMap((t) => parseTrack(t) ?? []), LIST_MAX);
  const lists = (Array.isArray(r.playlists) ? r.playlists : []).slice(0, PLAYLISTS_MAX).flatMap((v) => {
    const l = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return typeof l.name === "string" && l.name.trim() ? [{ name: l.name.trim(), tracks: songs(l.tracks) }] : [];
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
  return list.tracks.length ? { songs: list.tracks } : { error: `The playlist ${EMPTY}` };
}

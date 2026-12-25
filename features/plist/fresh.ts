import { tooOld } from "./age.ts";
import { withoutKids } from "./merge.ts";
import type { HistoryItem, Like, Plist, Track } from "@/shared/lib/types";

/*
 * Keeps the saved details of songs fresh. YouTube lets an app keep a song's title, channel and picture for 30 days and
 * then asks it to get them again or delete them (Developer Policies III.E.4.d). No browser code, so it can be tested.
 * ./use-fresh.ts runs it and app/api/video/fresh answers it.
 */

const DAY = 24 * 60 * 60 * 1000;
/** Five days early, so that a day without internet or without units left does no harm. */
export const FRESH_MS = 25 * DAY;
/** The most ids YouTube takes in one request, which costs 1 unit however many there are. */
export const BATCH = 50;

export type Songs = { queue: Track[]; playlists: Plist[]; likes: Like[]; history: HistoryItem[] };

/** Every song that is kept, the queue first, as those play soonest. A song can come more than once. */
const all = (s: Songs) => [
  ...s.queue,
  ...s.likes.map((l) => l.track),
  ...s.playlists.flatMap((p) => p.tracks),
  ...s.history.map((h) => h.track),
];

/** The newest details of each song, by its id. Songs that were never checked, or too long ago, are left out. */
export function newest(songs: Songs, now = Date.now()): Map<string, Track> {
  const out = new Map<string, Track>();
  for (const t of all(songs)) if (!tooOld(t, now) && (t.checked ?? 0) > (out.get(t.id)?.checked ?? 0)) out.set(t.id, t);
  return out;
}

/** The next songs to ask YouTube about: never checked, or too long ago. At most one batch. */
export function due(songs: Songs, now: number): string[] {
  const known = newest(songs, now);
  const ids = new Set<string>();
  for (const { id } of all(songs)) {
    if (/^[\w-]{11}$/.test(id) && now - (known.get(id)?.checked ?? 0) >= FRESH_MS) ids.add(id);
    if (ids.size === BATCH) break;
  }
  return [...ids];
}

/** What is kept of a song that YouTube no longer has: only its id. */
export const gone = (id: string, now: number): Track => ({
  id,
  title: "Video not available",
  channel: "",
  thumb: "/mascots/chill.webp",
  checked: now,
});

/** A function that swaps a song for its newer details. A song without newer ones stays the same object. */
export const swap = (known: Map<string, Track>) => (t: Track) => {
  const next = known.get(t.id);
  return next && (next.checked ?? 0) > (t.checked ?? 0) ? next : t;
};

function each<T>(list: T[], change: (item: T) => T): T[] {
  const next = list.map(change);
  return next.some((item, i) => item !== list[i]) ? next : list;
}

/** One more, not "now": the copy wins over the same one elsewhere, but never over a change made on another device. */
const bump = (at: number | undefined) => (at === undefined ? undefined : at + 1);

/**
 * Puts the newest details into everything that is kept. Lists without a change stay the same objects.
 * Videos that turn out to be made for kids leave the history. Playlists and likes get a stamp that is one higher, so that sync sends them.
 */
export function renew<S extends Omit<Songs, "queue">>(songs: S, known: Map<string, Track>): S {
  const one = swap(known);
  return {
    ...songs,
    playlists: each(songs.playlists, (p) => {
      const tracks = each(p.tracks, one);
      return tracks === p.tracks ? p : { ...p, tracks, updatedAt: bump(p.updatedAt) };
    }),
    likes: each(songs.likes, (l) => {
      const track = one(l.track);
      return track === l.track ? l : { ...l, track, updatedAt: l.updatedAt + 1 };
    }),
    history: withoutKids(
      each(songs.history, (h) => {
        const track = one(h.track);
        return track === h.track ? h : { ...h, track };
      }),
    ),
  };
}

/** The songs in the history that turn out to be made for kids. */
export const kidsIn = (history: HistoryItem[], known: Map<string, Track>) => [
  ...new Set(history.filter((h) => h.track.kids || known.get(h.track.id)?.kids).map((h) => h.track.id)),
];

/** Whether a song is kept somewhere with older details than elsewhere. */
export function uneven(songs: Songs, now = Date.now()): boolean {
  const one = swap(newest(songs, now));
  return all(songs).some((t) => one(t) !== t);
}

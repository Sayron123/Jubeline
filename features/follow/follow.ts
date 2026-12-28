import { KEEP_MS } from "../plist/age.ts";
import { FRESH_MS } from "../plist/fresh.ts";
import { mergeNewest } from "../plist/merge.ts";
import { isChannel, type News } from "./news.ts";
import type { Follow, Track } from "@/shared/lib/types";

/* The artists a person follows. No browser code, so it can be tested. */

/** Each one can cost YouTube units again after 6 hours (app/api/artists). */
export const MOST = 100;
/** Rows kept, with those of artists no longer followed. supabase/migrations/20261227120000_follows.sql keeps as many. */
export const ROWS = 500;

export const followed = (list: Follow[]) => list.filter((f) => f.following);
export const isFollowed = (list: Follow[], id?: string) => !!id && list.some((f) => f.id === id && f.following);

/** Followed ones first, then the newest. */
const cut = (list: Follow[]) =>
  list.length <= ROWS ? list : [...list].sort((a, b) => Number(b.following) - Number(a.following) || b.updatedAt - a.updatedAt).slice(0, ROWS);

const topicsOf = (f?: Follow) => (f?.topics?.length ? { topics: f.topics } : null);

/**
 * Follows or unfollows an artist.
 * @param song - one of the artist's, for the name until the Following page asks YouTube for it. Only a song with a known
 *   age can give it.
 */
export function setFollow(list: Follow[], id: string, following: boolean, song?: Track, now = Date.now()): Follow[] {
  const had = list.find((f) => f.id === id);
  const fresh = { id, name: song?.checked ? song.channel : "", thumb: "", checked: song?.checked, ...topicsOf(had) };
  return cut([{ ...(had?.name ? had : fresh), following, updatedAt: Math.max(now, (had?.updatedAt ?? 0) + 1) }, ...list.filter((f) => f !== had)]);
}

/** An artist keeps the "- Topic" channels from here, whichever copy wins, as `remote` comes without them. */
export function mergeFollows(local: Follow[], remote: Follow[]): Follow[] {
  const mine = new Map(local.map((f) => [f.id, f]));
  return cut(mergeNewest(local, remote, (f) => f.id).map((f) => ({ ...f, ...topicsOf(mine.get(f.id)) })));
}

/** Without a name and picture that are too old to keep. YouTube allows 30 days (Developer Policies III.E.4.d). */
export const fit = (f: Follow, now = Date.now()): Follow =>
  f.checked !== undefined && now - f.checked < KEEP_MS ? f : { id: f.id, name: "", thumb: "", following: f.following, updatedAt: f.updatedAt, ...topicsOf(f) };

/** What was saved on this device. Anything else in there is left out. */
export function readFollows(raw: unknown, now = Date.now()): Follow[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((f) => f && isChannel(f.id) && typeof f.updatedAt === "number")
    .map((f) =>
      fit(
        {
          id: f.id,
          name: typeof f.name === "string" ? f.name : "",
          thumb: typeof f.thumb === "string" ? f.thumb : "",
          checked: typeof f.checked === "number" ? f.checked : undefined,
          following: f.following !== false,
          updatedAt: f.updatedAt,
          ...(Array.isArray(f.topics) && topicsOf({ ...f, topics: f.topics.filter(isChannel) })),
        },
        now,
      ),
    );
}

/**
 * Puts in names and pictures YouTube gave just now. Only new ones or ones close to their limit count as a change, so
 * that opening the page does not send all of them to the account again. A list without a change stays the same object.
 */
export function rename(list: Follow[], news: News[]): Follow[] {
  const known = new Map(news.map((n) => [n.artist.id, n]));
  const next = list.map((f) => {
    const n = known.get(f.id);
    if (!n || n.checked <= (f.checked ?? 0)) return f;
    const { name, thumb } = n.artist;
    if (f.name === name && f.thumb === thumb && n.checked - (f.checked ?? 0) < FRESH_MS) return f;
    // One more, not "now": it never wins over a change made on another device.
    return { ...f, name, thumb, checked: n.checked, updatedAt: f.updatedAt + 1 };
  });
  return next.some((f, i) => f !== list[i]) ? next : list;
}

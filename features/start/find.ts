import { topicOf, type News, type Video } from "../follow/news.ts";
import { KINDS, OTHER } from "./kinds.ts";
import type { HistoryItem, Track } from "@/shared/lib/types";

/* What the "Find a video" page shows. No browser code, so it can be tested. ./page.tsx draws it. */

/** Where the chosen kinds are kept, on this device only. */
export const KEY = "jubeline:kinds";

const YEAR = 365 * 86_400_000;
/** Longer is a mix, a radio show or a concert. */
const LONG = 15 * 60;
/** Around the songs, artists also post these. */
const EXTRA = /\b(v?logs?|on the set|station|behind|making|teasers?|trailer|reacts?|reaction|interview|diar(y|ies)|recap|episode|ep\.|practice|sketch|unboxing|guess(es)?)\b/i;

const SHOW = 10;

/** The saved kinds, in the order of KINDS. Anything unknown is left out. */
export function readKinds(raw: string | null): string[] {
  try {
    const saved: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(saved) ? KINDS.filter((k) => saved.includes(k.id)).map((k) => k.id) : [];
  } catch {
    return [];
  }
}

/** The name without what stands in brackets, as one song often comes out as "(Audio)" and "(Lyric Video)". */
const nameOf = ({ track }: Video) => track.title.replace(/[([].*?[)\]]/g, "").trim().toLowerCase() || track.title;

const isSong = ({ track, secs }: Video) => !(secs && secs > LONG) && !EXTRA.test(track.title);

/**
 * The newest songs of several artists, newest first. Two of each at most, so that one who posts every day doesn't fill
 * the row. An artist without a song shows the newest of what there is, and so does a channel that is not about music.
 * @param heard - songs to leave out
 */
export function newSongs(all: News[], heard: ReadonlySet<string> = new Set(), now = Date.now()): Video[] {
  const seen = new Set(heard);
  return all
    .flatMap(({ artist, videos }) => {
      const songs = OTHER.has(artist.id) ? [] : videos.filter(isSong);
      const names = new Set<string>();
      return (songs.length ? songs : videos)
        .filter((v) => !heard.has(v.track.id) && !names.has(nameOf(v)) && names.add(nameOf(v)))
        .slice(0, 2);
    })
    .filter((v) => now - v.at < YEAR)
    .sort((a, b) => b.at - a.at)
    .filter((v) => !seen.has(v.track.id) && seen.add(v.track.id))
    .slice(0, SHOW);
}

/** The most used first. What was used last wins between equals, as the history starts with the newest. */
function most<T>(list: T[], key: (x: T) => string): T[] {
  const uses = new Map<string, { first: T; n: number }>();
  for (const x of list) {
    const had = uses.get(key(x));
    if (had) had.n++;
    else uses.set(key(x), { first: x, n: 1 });
  }
  return [...uses.values()].filter((u) => u.n > 1).sort((a, b) => b.n - a.n).map((u) => u.first);
}

/** Songs somebody started more than once. Empty until there are three, as a row of one says little. */
export function often(plays: HistoryItem[]): Track[] {
  const songs = most(plays.map((h) => h.track), (t) => t.id);
  return songs.length < 3 ? [] : songs.slice(0, SHOW);
}

/** The channels of the five artists played most. YouTube has no new videos for a "- Topic" channel. */
export const played = (plays: HistoryItem[]): string[] =>
  most(plays.flatMap(({ track }) => (track.channelId && !topicOf(track.channel) ? track.channelId : [])), (id) => id).slice(0, 5);

/** The chosen song first and the rest of its row after it, so that the music goes on. */
export const from = (tracks: Track[], i: number): Track[] => [...tracks.slice(i), ...tracks.slice(0, i)];

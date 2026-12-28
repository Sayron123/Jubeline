import { topicOf } from "../follow/news.ts";
import type { Follow } from "@/shared/lib/types";
import { plan } from "./find.ts";
import { plain, type Library } from "./mine.ts";

/** Something the person may be typing: what they searched for before, or an artist from their library. */
export type Guess = { text: string; kind: "past" | "artist" };

const SHOWN = 5;
/** Rows kept for artists when many past searches fit too. */
const FOR_ARTISTS = 2;

const wordsOf = (s: string) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Artists by how much of them the person has: followed ones first, then those with the most songs. */
function artists({ likes, playlists, history }: Library, follows: Follow[]): string[] {
  const seen = new Map<string, { name: string; songs: number }>();
  const count = (channel: string, songs: number) => {
    const name = topicOf(channel) || channel.trim();
    if (!name) return;
    const had = seen.get(plain(name));
    if (had) had.songs += songs;
    else seen.set(plain(name), { name, songs });
  };
  for (const f of follows) if (f.following) count(f.name, 1e6);
  for (const l of likes) if (l.liked) count(l.track.channel, 1);
  for (const p of playlists) if (!p.deleted) for (const t of p.tracks) count(t.channel, 1);
  for (const h of history) count(h.track.channel, 1);
  return [...seen.values()].sort((a, b) => b.songs - a.songs).map((a) => a.name);
}

/**
 * Predictions for the search field. They come only from this device: nothing is sent while typing, and no search is used.
 *
 * @param typed - the text in the field. Every word must start a word of the prediction; accents and case don't matter.
 * @param past - past searches, newest first. Without text, the newest ones are the predictions.
 */
export function guess(typed: string, past: string[], library: Library, follows: Follow[]): Guess[] {
  const old = (list: string[]): Guess[] => list.map((text) => ({ text, kind: "past" }));
  if (!typed.trim()) return old(past.slice(0, SHOWN));
  const words = wordsOf(typed);
  if (!words.length || plan(typed.trim()).kind !== "search") return [];
  const whole = plain(typed.trim());
  const fits = (text: string) => {
    const has = wordsOf(text);
    return plain(text) !== whole && words.every((w) => has.some((h) => h.startsWith(w)));
  };
  const before = past.filter(fits);
  const known = new Set(before.map(plain));
  const names = artists(library, follows).filter((name) => !known.has(plain(name)) && fits(name));
  const mine = before.slice(0, SHOWN - Math.min(names.length, FOR_ARTISTS));
  return [...old(mine), ...names.slice(0, SHOWN - mine.length).map((text): Guess => ({ text, kind: "artist" }))];
}

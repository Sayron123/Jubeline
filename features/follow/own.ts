import { followed } from "./follow.ts";
import { topicOf } from "./news.ts";
import type { Follow, Track } from "@/shared/lib/types";

/* Finds an artist's own channel for a song from a "- Topic" one, which can't be followed. No browser code, so it can be
 * tested. */

/** Channels to choose from. */
const MOST = 4;

/** How long our server keeps found songs for everybody (searchCache in shared/lib/server.ts). */
const KEPT = 7 * 86_400_000;

/** A song that was just found by search, as old as it can be. A followed artist's name is only kept with its age. */
export const aged = (t: Track, now = Date.now()): Track => ({ checked: now - KEPT, ...t });

/** A name without what artists add to it on YouTube: "BINI Official" and "BINI" are the same. */
const plain = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/vevo$/, "")
    .replace(/\b(official|music|channel|tv)\b/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");

/** Whether the channel has the artist's name, apart from words such as "Official". */
export const sameName = (artist: string, channel: string) => !!plain(artist) && plain(artist) === plain(channel);

/**
 * A song of each channel that can be the artist's own, the likeliest first. The person picks, as names repeat on YouTube.
 *
 * @param tracks - songs that are known or were just found, the best match first
 */
export function ownChannels(artist: string, tracks: Track[]): Track[] {
  const name = plain(artist);
  if (!name) return [];
  // A short name such as "NF" is a part of too many others.
  const seen = new Set<string>();
  return tracks
    .filter((t) => t.channelId && !topicOf(t.channel) && (sameName(artist, t.channel) || (name.length > 3 && plain(t.channel).includes(name))))
    .filter((t) => !seen.has(t.channelId!) && seen.add(t.channelId!))
    .sort((a, b) => Number(sameName(artist, b.channel)) - Number(sameName(artist, a.channel)))
    .slice(0, MOST);
}

/** Remembers which artist's songs a "- Topic" channel has. Only one artist has it, the last one the person picked. */
export const linkTopic = (list: Follow[], id: string, topicId: string): Follow[] =>
  list.map((f) => {
    const others = (f.topics ?? []).filter((t) => t !== topicId);
    if (f.id === id) return { ...f, topics: [...others, topicId] };
    return others.length === (f.topics ?? []).length ? f : { ...f, topics: others };
  });

/**
 * The followed channel that stands for the artist of a song. For a "- Topic" one that is the channel the person picked
 * for it, or else one with the artist's name.
 */
export function followOf(follows: Follow[], song: Track): Follow | undefined {
  const topic = topicOf(song.channel);
  const list = followed(follows);
  return list.find((f) => f.id === song.channelId || (!!song.channelId && f.topics?.includes(song.channelId))) ?? list.find((f) => !!topic && sameName(topic, f.name));
}

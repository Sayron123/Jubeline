import type { Track } from "@/shared/lib/types";
import { CHANNEL_ID, decodeEntities, parseVideos, type Snippet } from "../player/lib/youtube.ts";

/* An artist's newest videos, from YouTube's answers. No browser code, so it can be tested. app/api/artists uses it. */

export type Artist = { id: string; name: string; thumb: string };
export type Video = { track: Track; /** When it came out, in milliseconds. */ at: number };
/** `artist` has no name when YouTube no longer has the channel. */
export type News = { artist: Artist; videos: Video[]; /** When YouTube said so. */ checked: number };

/** Artists in one request to our server. */
export const ASK = 10;
/** Videos kept of each artist. */
const NEWEST = 10;
/** YouTube's category for music, which Search asks for too. */
const MUSIC = "10";

export const isChannel = (id: unknown): id is string => typeof id === "string" && CHANNEL_ID.test(id);

/**
 * The artist's name when YouTube made the channel by itself ("NF - Topic"), else empty. YouTube has no list of uploads
 * for those: playlistItems answers 404 for every one tried (2026-12-27), so there are no new videos to show.
 */
export const topicOf = (channel: string) => /^(.+) - Topic$/.exec(channel.trim())?.[1].trim() ?? "";

export type Channels = {
  kind?: string;
  items?: {
    id?: string;
    snippet?: { title?: string; thumbnails?: Record<string, { url: string }> };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  }[];
};

/** Each channel with the playlist of its uploads. YouTube leaves `items` out when it has none of them. */
export function parseChannels(json: Channels): Map<string, { artist: Artist; uploads?: string }> {
  if (!Array.isArray(json.items) && json.kind !== "youtube#channelListResponse") throw new Error("No channels");
  const out = new Map<string, { artist: Artist; uploads?: string }>();
  for (const { id, snippet, contentDetails } of json.items ?? []) {
    if (!id || !snippet) continue;
    const pic = snippet.thumbnails?.medium ?? snippet.thumbnails?.default;
    out.set(id, { artist: { id, name: decodeEntities(snippet.title ?? ""), thumb: pic?.url ?? "" }, uploads: contentDetails?.relatedPlaylists?.uploads });
  }
  return out;
}

type Item = {
  id?: string;
  snippet?: Snippet & { publishedAt?: string; categoryId?: string; liveBroadcastContent?: string };
  status?: { embeddable?: boolean; privacyStatus?: string; madeForKids?: boolean };
};
export type Videos = { items?: Item[] };

/**
 * The newest videos that can play here, newest first. Only music, or everything when the channel posts no music.
 * They count as checked, so the player doesn't ask YouTube about them again.
 */
export function newestOf(json: Videos, checked: number): Video[] {
  const items = (json.items ?? []).filter(
    ({ snippet, status }) =>
      status?.embeddable !== false && (status?.privacyStatus ?? "public") === "public" && (snippet?.liveBroadcastContent ?? "none") === "none",
  );
  const music = items.filter((it) => it.snippet?.categoryId === MUSIC);
  const chosen = music.length ? music : items;
  const at = new Map(chosen.map((it) => [it.id, Date.parse(it.snippet?.publishedAt ?? "") || 0]));
  return parseVideos({ items: chosen })
    .map((t) => ({ track: { ...t, checked }, at: at.get(t.id) ?? 0 }))
    .sort((a, b) => b.at - a.at)
    .slice(0, NEWEST);
}

/** Videos of several artists in one list, newest first, each once. */
export function together(all: News[], max = 50): Video[] {
  const seen = new Set<string>();
  return all
    .flatMap((n) => n.videos)
    .sort((a, b) => b.at - a.at)
    .filter((v) => !seen.has(v.track.id) && seen.add(v.track.id))
    .slice(0, max);
}

/** How long ago a video came out, in the reader's language: "3 days ago". */
export function ago(at: number, now = Date.now(), lang?: string): string {
  const days = Math.max(0, Math.floor((now - at) / 86_400_000));
  const say = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (days < 7) return say.format(-days, "day");
  if (days < 31) return say.format(-Math.floor(days / 7), "week");
  if (days < 365) return say.format(-Math.floor(days / 30.5), "month");
  return say.format(-Math.floor(days / 365), "year");
}

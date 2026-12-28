import type { Track } from "@/shared/lib/types";
import { CHANNEL_ID, decodeEntities, parseVideos, type Snippet } from "../player/lib/youtube.ts";

/* An artist's newest videos, from YouTube's answers. No browser code, so it can be tested. app/api/artists uses it. */

export type Artist = { id: string; name: string; thumb: string };
export type Video = { track: Track; /** When it came out, in milliseconds. */ at: number; /** Its length. */ secs?: number };
/** `artist` has no name when YouTube no longer has the channel. */
export type News = { artist: Artist; videos: Video[]; /** When YouTube said so. */ checked: number };

/** Artists in one request to our server. */
export const ASK = 10;
/** Videos kept of each artist. */
const NEWEST = 10;
/** Seconds. Anything shorter is a clip and not a song. Shorts can be three minutes, but most are under one. */
const CLIP = 90;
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
  contentDetails?: { duration?: string };
};
export type Videos = { items?: Item[] };

/**
 * The newest videos that can play here, newest first. Only music, or everything when the channel posts no music. Shorts
 * and other clips are left out when there is something longer: some artists post more than ten in a row.
 * They count as checked, so the player doesn't ask YouTube about them again.
 * @param all - the channel is not about music, so its other videos count as much as music
 */
export function newestOf(json: Videos, checked: number, all = false): Video[] {
  const items = (json.items ?? []).filter(
    ({ snippet, status }) =>
      status?.embeddable !== false && (status?.privacyStatus ?? "public") === "public" && (snippet?.liveBroadcastContent ?? "none") === "none",
  );
  const music = items.filter((it) => it.snippet?.categoryId === MUSIC);
  const right = music.length && !all ? music : items;
  const secs = new Map(right.map((it) => [it.id, lengthOf(it.contentDetails?.duration)]));
  const whole = right.filter((it) => (secs.get(it.id) ?? CLIP) >= CLIP);
  const chosen = whole.length ? whole : right;
  const at = new Map(chosen.map((it) => [it.id, Date.parse(it.snippet?.publishedAt ?? "") || 0]));
  return parseVideos({ items: chosen })
    .map((t) => ({ track: { ...t, checked }, at: at.get(t.id) ?? 0, secs: secs.get(t.id) }))
    .sort((a, b) => b.at - a.at)
    .slice(0, NEWEST);
}

/** Seconds in YouTube's way to write a length, as "PT3M25S". Undefined when it isn't one. */
export function lengthOf(text = ""): number | undefined {
  const [, d, h, m, s] = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(text) ?? [];
  return d || h || m || s ? Number(d ?? 0) * 86_400 + Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0) : undefined;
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

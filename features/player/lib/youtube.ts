import type { Track } from "@/shared/lib/types";

const API = "https://www.googleapis.com/youtube/v3";

export class YouTubeError extends Error {
  readonly status: number;
  readonly quota: boolean;

  constructor(msg: string, status: number, quota = false) {
    super(msg);
    this.status = status;
    this.quota = quota;
  }
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

export type Snippet = {
  title?: string;
  channelTitle?: string;
  channelId?: string;
  videoOwnerChannelTitle?: string;
  videoOwnerChannelId?: string;
  thumbnails?: Record<string, { url: string }>;
};

function thumbOf(s: Snippet, id: string): string {
  const t = s.thumbnails;
  return t?.medium?.url ?? t?.default?.url ?? `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

export const CHANNEL_ID = /^UC[\w-]{22}$/;

/** @param owner - the channel of the video itself. In a playlist, `channelId` is the one that made the playlist. */
function toTrack(id: string, s: Snippet, owner = s.channelId): Track {
  return {
    id,
    title: decodeEntities(s.title ?? "Untitled"),
    // As YouTube gives it, also with " - Topic": search results must not be changed (Developer Policies III.C).
    channel: decodeEntities(s.videoOwnerChannelTitle ?? s.channelTitle ?? ""),
    thumb: thumbOf(s, id),
    ...(owner && CHANNEL_ID.test(owner) && { channelId: owner }),
  };
}

export function parseSearch(json: { items?: { id?: { videoId?: string }; snippet?: Snippet }[] }): Track[] {
  const out: Track[] = [];
  for (const it of json.items ?? []) {
    const id = it.id?.videoId;
    if (id && it.snippet) out.push(toTrack(id, it.snippet));
  }
  return out;
}

export function parsePlaylistItems(json: {
  items?: {
    snippet?: Snippet & { resourceId?: { videoId?: string } };
  }[];
}): Track[] {
  const out: Track[] = [];
  for (const it of json.items ?? []) {
    const s = it.snippet;
    const id = s?.resourceId?.videoId;
    if (!s || !id) continue;
    if (s.title === "Private video" || s.title === "Deleted video") continue;
    out.push(toTrack(id, s, s.videoOwnerChannelId ?? ""));
  }
  return out;
}

export function parseVideos(json: { items?: { id?: string; snippet?: Snippet; status?: { madeForKids?: boolean } }[] }): Track[] {
  const out: Track[] = [];
  for (const it of json.items ?? []) {
    if (it.id && it.snippet) out.push({ ...toTrack(it.id, it.snippet), ...(it.status?.madeForKids && { kids: true }) });
  }
  return out;
}

export async function ytFetch<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new YouTubeError("YOUTUBE_API_KEY is not set", 503);
  const url = new URL(`${API}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, { headers: { "x-goog-api-key": key }, redirect: "error", cache: "no-store" });
  if (!res.ok) {
    let reason = "";
    try {
      const body = await res.json();
      reason = body?.error?.errors?.[0]?.reason ?? "";
    } catch {}
    const quota = res.status === 403 && /quota|rateLimit/i.test(reason);
    throw new YouTubeError(`YouTube API ${res.status} ${reason}`.trim(), res.status, quota);
  }
  return (await res.json()) as T;
}

export function parsePlaylistId(input: string): string | null {
  const s = input.trim();
  const m = s.match(/[?&]list=([\w-]+)/);
  if (m) return m[1];
  if (/^(PL|UU|LL|FL|OL|RD)[\w-]{10,}$/.test(s)) return s;
  return null;
}

export function parseVideoId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname === "youtu.be") return u.pathname.slice(1, 12) || null;
    if (/(^|\.)youtube\.com$/.test(u.hostname)) {
      const v = u.searchParams.get("v");
      if (v && /^[\w-]{11}$/.test(v)) return v;
      const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/);
      if (m) return m[1];
    }
  } catch {}
  return null;
}

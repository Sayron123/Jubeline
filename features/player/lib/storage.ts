import { mergeHistory } from "../../plist/merge.ts";
import type { HistoryItem, Like, Plist, RepeatMode, Track } from "@/shared/lib/types";

const KEY = "jubeline:v1";

export type Saved = {
  queue: Track[];
  current: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  playlists: Plist[];
  likes: Like[];
  history: HistoryItem[];
};

export const EMPTY: Saved = {
  queue: [],
  current: -1,
  volume: 80,
  shuffle: false,
  repeat: "off",
  playlists: [],
  likes: [],
  history: [],
};

const isTrack = (t: unknown): t is Track =>
  !!t && typeof t === "object" && typeof (t as Track).id === "string" && typeof (t as Track).title === "string";

export function load(id?: string): Saved {
  try {
    // Where the website's player used to float on the page, up to 0.6.0.
    localStorage.removeItem("jubeline:frame");
    // The size of the video, from a button that is gone.
    localStorage.removeItem("jubeline:video");
    const owner = localStorage.getItem("jubeline:sync-owner");
    if (owner) {
      const old = localStorage.getItem(KEY);
      if (old && !localStorage.getItem(KEY + ":" + owner)) localStorage.setItem(KEY + ":" + owner, old);
      localStorage.removeItem(KEY);
      localStorage.removeItem("jubeline:sync-owner");
    }
    const saved = id ? localStorage.getItem(KEY + ":" + id) : null;
    const raw = saved ?? localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const d = JSON.parse(raw) as Partial<Saved>;
    if (id && saved === null) {
      localStorage.setItem(KEY + ":" + id, raw);
      localStorage.removeItem(KEY);
    }
    const q = Array.isArray(d.queue) ? d.queue.filter(isTrack) : [];
    return {
      queue: q,
      current: typeof d.current === "number" && Number.isInteger(d.current) && d.current >= 0 && d.current < q.length ? d.current : -1,
      volume: typeof d.volume === "number" ? Math.min(100, Math.max(0, d.volume)) : 80,
      shuffle: !!d.shuffle,
      repeat: d.repeat === "all" || d.repeat === "one" ? d.repeat : "off",
      playlists: Array.isArray(d.playlists)
        ? d.playlists
            .filter((p) => p && typeof p.id === "string" && typeof p.name === "string" && Array.isArray(p.tracks))
            .map((p) => ({ ...p, tracks: p.tracks.filter(isTrack) }))
        : [],
      likes: Array.isArray(d.likes)
        ? d.likes
            .filter((l) => l && isTrack(l.track) && typeof l.updatedAt === "number")
            .map((l) => ({ track: l.track, liked: l.liked !== false, updatedAt: l.updatedAt }))
        : [],
      history: Array.isArray(d.history)
        ? mergeHistory(d.history.filter((h) => h && isTrack(h.track) && typeof h.at === "number"), [])
        : [],
    };
  } catch {
    return EMPTY;
  }
}

export function save(s: Saved, id?: string) {
  try {
    localStorage.setItem(id ? KEY + ":" + id : KEY, JSON.stringify(s));
  } catch {}
}

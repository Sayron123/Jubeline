import { HISTORY_MAX } from "./merge";
import type { HistoryItem, Like, Playlist, RepeatMode, Track } from "./types";

const KEY = "jubeline:v1";

export type Saved = {
  queue: Track[];
  current: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  playlists: Playlist[];
  likes: Like[];
  history: HistoryItem[];
};

export const EMPTY: Saved = { queue: [], current: -1, volume: 80, shuffle: false, repeat: "off", playlists: [], likes: [], history: [] };

const isTrack = (t: unknown): t is Track =>
  !!t && typeof t === "object" && typeof (t as Track).id === "string" && typeof (t as Track).title === "string";

export function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const d = JSON.parse(raw) as Partial<Saved>;
    const queue = Array.isArray(d.queue) ? d.queue.filter(isTrack) : [];
    return {
      queue,
      current: typeof d.current === "number" && d.current < queue.length ? d.current : -1,
      volume: typeof d.volume === "number" ? Math.min(100, Math.max(0, d.volume)) : 80,
      shuffle: !!d.shuffle,
      repeat: d.repeat === "all" || d.repeat === "one" ? d.repeat : "off",
      playlists: Array.isArray(d.playlists)
        ? d.playlists
            .filter((p) => p && typeof p.id === "string" && typeof p.name === "string" && Array.isArray(p.tracks))
            .map((p) => ({ ...p, tracks: p.tracks.filter(isTrack) }))
        : [],
      likes: Array.isArray(d.likes)
        ? d.likes.filter((l) => l && isTrack(l.track) && typeof l.updatedAt === "number").map((l) => ({ track: l.track, liked: l.liked !== false, updatedAt: l.updatedAt }))
        : [],
      history: Array.isArray(d.history)
        ? d.history.filter((h) => h && isTrack(h.track) && typeof h.at === "number").slice(0, HISTORY_MAX)
        : [],
    };
  } catch {
    return EMPTY;
  }
}

export function save(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // storage full or blocked: keep playing without saving
  }
}

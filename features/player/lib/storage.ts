import { mergeHistory } from "../../plist/merge.ts";
import { packPictures, unpackPictures } from "../../plist/picture.ts";
import { adoptPast, clearPast } from "../../queue/past.ts";
import { readFollows } from "../../follow/follow.ts";
import type { Follow, HistoryItem, Like, Plist, RepeatMode, Track } from "@/shared/lib/types";

const KEY = "jubeline:v1";
/** Playlist pictures, apart from the library: they are written only when one changes, and make room when storage is full. */
export const PICTURES = "jubeline:pictures";

const keyOf = (base: string, id?: string) => (id ? base + ":" + id : base);

/** The pictures written last, by their stamps. */
let written = "";

export type Saved = {
  queue: Track[];
  current: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  playlists: Plist[];
  likes: Like[];
  history: HistoryItem[];
  follows: Follow[];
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
  follows: [],
};

const isTrack = (t: unknown): t is Track =>
  !!t && typeof t === "object" && typeof (t as Track).id === "string" && typeof (t as Track).title === "string";

export function load(id?: string): Saved {
  written = "";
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
    if (id) adoptPast(id);
    const saved = id ? localStorage.getItem(KEY + ":" + id) : null;
    const raw = saved ?? localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const d = JSON.parse(raw) as Partial<Saved>;
    const pictures = localStorage.getItem(saved === null ? PICTURES : keyOf(PICTURES, id));
    if (id && saved === null) {
      // Taken out first, because a nearly full storage has no room for two copies.
      localStorage.removeItem(PICTURES);
      localStorage.removeItem(KEY);
      try {
        localStorage.setItem(KEY + ":" + id, raw);
        if (pictures) localStorage.setItem(keyOf(PICTURES, id), pictures);
      } catch {
        if (!localStorage.getItem(KEY + ":" + id)) localStorage.setItem(KEY, raw);
      }
    }
    const q = Array.isArray(d.queue) ? d.queue.filter(isTrack) : [];
    return {
      queue: q,
      current: typeof d.current === "number" && Number.isInteger(d.current) && d.current >= 0 && d.current < q.length ? d.current : -1,
      volume: typeof d.volume === "number" ? Math.min(100, Math.max(0, d.volume)) : 80,
      shuffle: !!d.shuffle,
      repeat: d.repeat === "all" || d.repeat === "one" ? d.repeat : "off",
      playlists: Array.isArray(d.playlists)
        ? unpackPictures(
            d.playlists
              .filter((p) => p && typeof p.id === "string" && typeof p.name === "string" && Array.isArray(p.tracks))
              .map((p) => ({ ...p, tracks: p.tracks.filter(isTrack) })),
            pictures,
          )
        : [],
      likes: Array.isArray(d.likes)
        ? d.likes
            .filter((l) => l && isTrack(l.track) && typeof l.updatedAt === "number")
            .map((l) => ({ track: l.track, liked: l.liked !== false, updatedAt: l.updatedAt }))
        : [],
      history: Array.isArray(d.history)
        ? mergeHistory(d.history.filter((h) => h && isTrack(h.track) && typeof h.at === "number"), [])
        : [],
      follows: readFollows(d.follows),
    };
  } catch {
    return EMPTY;
  }
}

export function save(s: Saved, id?: string) {
  const library = JSON.stringify({ ...s, playlists: s.playlists.map(({ picture, pictureAt, ...pl }) => pl) });
  const stamps = JSON.stringify([id, s.playlists.filter((p) => p.pictureAt).map((p) => [p.id, p.pictureAt])]);
  try {
    localStorage.setItem(keyOf(KEY, id), library);
  } catch {
    // Storage is full, so the pictures give their room to the library until one of them changes.
    written = stamps;
    try {
      const pictures = localStorage.getItem(keyOf(PICTURES, id));
      localStorage.removeItem(keyOf(PICTURES, id));
      try {
        localStorage.setItem(keyOf(KEY, id), library);
      } catch {
        if (pictures) localStorage.setItem(keyOf(PICTURES, id), pictures);
      }
    } catch {}
  }
  if (written === stamps) return;
  written = stamps;
  try {
    if (s.playlists.some((p) => p.pictureAt)) localStorage.setItem(keyOf(PICTURES, id), packPictures(s.playlists));
    else localStorage.removeItem(keyOf(PICTURES, id));
  } catch {}
}

/** Removes an account's library from this device. */
export function forget(id: string) {
  localStorage.removeItem(keyOf(KEY, id));
  localStorage.removeItem(keyOf(PICTURES, id));
  clearPast(id);
}

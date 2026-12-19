export type Track = {
  id: string;
  title: string;
  channel: string;
  thumb: string;
};

export type Playlist = {
  id: string;
  name: string;
  tracks: Track[];
  /** ms since epoch of the last change; used to merge devices (newest wins) */
  updatedAt?: number;
  /** removed, kept so the removal syncs to other devices */
  deleted?: boolean;
};

/** A heart on a song. liked=false is kept so an un-like syncs too. */
export type Like = { track: Track; liked: boolean; updatedAt: number };

/** One play, newest first in lists. */
export type HistoryItem = { track: Track; at: number };

export type RepeatMode = "off" | "all" | "one";

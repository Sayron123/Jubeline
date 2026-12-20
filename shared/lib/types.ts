export type Track = {
  id: string;
  title: string;
  channel: string;
  thumb: string;
};

export type Plist = {
  id: string;
  name: string;
  tracks: Track[];

  updatedAt?: number;

  deleted?: boolean;
};

export type Like = { track: Track; liked: boolean; updatedAt: number };

export type HistoryItem = { track: Track; at: number };

export type RepeatMode = "off" | "all" | "one";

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
};

export type RepeatMode = "off" | "all" | "one";

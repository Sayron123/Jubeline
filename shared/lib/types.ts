export type Track = {
  id: string;
  title: string;
  channel: string;
  thumb: string;
  /** The YouTube channel of the video, for Follow. Missing on songs saved before 2026-12-27: the button asks for it. */
  channelId?: string;
  /** When YouTube last gave these details, in milliseconds (features/plist/fresh.ts). Missing: not checked yet. */
  checked?: number;
  /** Set by the daily job on the server: when it first knew of a song that was not checked (supabase/migrations). */
  seen?: number;
  /** YouTube says the video is made for kids. Known once the song was checked. */
  kids?: boolean;
};

export type Plist = {
  id: string;
  name: string;
  tracks: Track[];

  updatedAt?: number;

  deleted?: boolean;

  /** A small square image as a data URL, checked by isPicture. */
  picture?: string;
  /** When the picture last changed. Set without a picture, it says that the picture was removed. */
  pictureAt?: number;
};

export type Like = { track: Track; liked: boolean; updatedAt: number };

/** An artist the person follows in Jubeline. It changes nothing on YouTube. */
export type Follow = {
  /** The YouTube channel. */
  id: string;
  /** Name and picture, as YouTube gives them. Empty until the Following page asked for them. */
  name: string;
  thumb: string;
  /** When YouTube last gave the name and picture, in milliseconds. */
  checked?: number;
  /** False after Unfollow, so that other devices hear about it. */
  following: boolean;
  updatedAt: number;
  /** The "- Topic" channels whose songs are by this artist, as the person said. Only on this device: the database has no place for them. */
  topics?: string[];
};

export type HistoryItem = { track: Track; at: number };

export type RepeatMode = "off" | "all" | "one";

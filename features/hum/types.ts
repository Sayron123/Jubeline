import type { Track } from "@/shared/lib/types";

/** How sure the match is, in words. ACRCloud's own number never leaves the server. */
export type Match = "strong" | "good" | "maybe";

export type HumSong = {
  title: string;
  artist: string;
  match: Match;
  /** YouTube video ID, when ACRCloud knows one. */
  video?: string;
  /** The checked YouTube song, once the person picked it. */
  track?: Track;
};

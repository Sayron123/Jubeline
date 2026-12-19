import type { RepeatMode, Track } from "./types";

export const CONTROLS = [
  "pause",
  "resume",
  "next",
  "previous",
  "shuffle_on",
  "shuffle_off",
  "repeat_off",
  "repeat_all",
  "repeat_one",
  "clear_queue",
] as const;
export type Control = (typeof CONTROLS)[number];

export type PuffAction =
  | { type: "play"; track: Track }
  | { type: "queue"; track: Track; position: "next" | "end" }
  | { type: "control"; command: Control }
  | { type: "volume"; set?: number; delta?: number };

/** What the browser tells Puff about the player. Titles only: nothing personal. */
export type PuffContext = {
  playing: boolean;
  title: string;
  channel: string;
  queueLength: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
};

export type RestReason = "off" | "no_key" | "cap" | "user_cap" | "limit" | "error";

export type PuffResponse = {
  reply: string;
  actions: PuffAction[];
  mode: "ai" | "basic";
  /** Set when AI was wanted but could not be used. */
  rest?: RestReason;
  aiRemaining: number | null;
};

import type { RepeatMode, Track } from "@/shared/lib/types";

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

/** A playlist Puff suggests. Nothing is saved until the user presses Save on its card. */
export type Draft = { name: string; tracks: Track[] };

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
  heard?: string;
  actions: PuffAction[];
  playlist?: Draft;
  mode: "ai" | "basic";

  rest?: RestReason;
  aiRemaining: number | null;
};

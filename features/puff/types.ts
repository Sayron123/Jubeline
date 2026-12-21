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
  mode: "ai" | "basic";

  rest?: RestReason;
  aiRemaining: number | null;
};

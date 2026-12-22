import { parseCmd, parseState, type RemoteCmd } from "../../remote/protocol.ts";
import type { RepeatMode, Track } from "@/shared/lib/types";

/**
 * How the desktop mini player window talks to the main window. Both load the app's own pages from the same
 * origin, so a BroadcastChannel reaches between them without any native permission. The main window keeps
 * the only YouTube player: the mini window asks for its state about twice a second and sends commands back.
 */
export const CHANNEL = "jubeline-mini";
/** How often the mini window asks for the state, which also moves its progress bar. */
export const ASK_MS = 500;

export type MiniState = {
  playing: boolean;
  track: Track | null;
  time: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  liked: boolean;
};

/** The remote-control commands the mini player has buttons for, plus Like. */
export type MiniCmd = Extract<RemoteCmd, { t: "toggle" | "next" | "prev" | "volume" | "shuffle" | "repeat" }> | { t: "like" };

export type MiniMsg = { t: "ask" } | { t: "cmd"; cmd: MiniCmd } | { t: "state"; state: MiniState; cfg: unknown };

const ALLOWED = new Set(["toggle", "next", "prev", "volume", "shuffle", "repeat"]);

/**
 * Checks a command from the mini window before the player runs it.
 *
 * @returns the command, or null for anything the mini player has no button for (such as starting a song)
 */
export function parseMiniCmd(raw: unknown): MiniCmd | null {
  if ((raw as { t?: unknown } | null)?.t === "like") return { t: "like" };
  const cmd = parseCmd(raw);
  return cmd && ALLOWED.has(cmd.t) ? (cmd as MiniCmd) : null;
}

/**
 * Checks the state from the main window. Titles and channel names come from YouTube, so they are cut to size
 * here and only ever shown as text.
 *
 * @returns the state, or null when it does not have the right shape
 */
export function parseMiniState(raw: unknown): MiniState | null {
  const s = parseState(raw);
  if (!s) return null;
  const { playing, track, time, duration, volume, shuffle, repeat } = s;
  return { playing, track, time, duration, volume, shuffle, repeat, liked: (raw as { liked?: unknown }).liked === true };
}

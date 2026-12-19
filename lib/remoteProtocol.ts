import type { RepeatMode, Track } from "./types";

// Messages on the private channel "remote:<owner id>".
// The phone sends "cmd", the PC sends "state". Both are plain JSON.

export const CHANNEL_PREFIX = "remote:";
/** The phone calls the PC offline when no state arrives for this long. */
export const OFFLINE_AFTER_MS = 3000;
/** How often the PC sends state while a phone is connected. */
export const HEARTBEAT_MS = 1000;
export const QUEUE_SHOWN = 30;

export type RemoteCmd =
  | { t: "hello" }
  | { t: "toggle" }
  | { t: "next" }
  | { t: "prev" }
  | { t: "seek"; to: number }
  | { t: "volume"; set: number }
  | { t: "shuffle"; on: boolean }
  | { t: "repeat"; mode: RepeatMode }
  | { t: "play"; track: Track }
  | { t: "queue"; track: Track }
  | { t: "playIndex"; i: number };

export type RemoteState = {
  playing: boolean;
  track: Track | null;
  time: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  current: number;
  queueLength: number;
  /** First songs only, to keep the message small. */
  queue: Track[];
  at: number;
};

const ID = /^[A-Za-z0-9_-]{11}$/;

export function parseTrack(v: unknown): Track | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>;
  if (typeof t.id !== "string" || !ID.test(t.id)) return null;
  const title = typeof t.title === "string" ? t.title.slice(0, 200) : "";
  if (!title) return null;
  const channel = typeof t.channel === "string" ? t.channel.slice(0, 120) : "";
  const thumb = typeof t.thumb === "string" && /^https:\/\/[\w.-]+\.(ytimg|ggpht|googleusercontent)\.com\//.test(t.thumb) ? t.thumb.slice(0, 300) : "";
  return { id: t.id, title, channel, thumb };
}

const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null;

/** Check a command from the network before the player acts on it. */
export function parseCmd(raw: unknown): RemoteCmd | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  switch (c.t) {
    case "hello":
    case "toggle":
    case "next":
    case "prev":
      return { t: c.t };
    case "seek": {
      const to = num(c.to, 0, 86400);
      return to === null ? null : { t: "seek", to };
    }
    case "volume": {
      const set = num(c.set, 0, 100);
      return set === null ? null : { t: "volume", set: Math.round(set) };
    }
    case "shuffle":
      return typeof c.on === "boolean" ? { t: "shuffle", on: c.on } : null;
    case "repeat":
      return c.mode === "off" || c.mode === "all" || c.mode === "one" ? { t: "repeat", mode: c.mode } : null;
    case "play":
    case "queue": {
      const track = parseTrack(c.track);
      return track ? { t: c.t, track } : null;
    }
    case "playIndex": {
      const i = num(c.i, 0, 99999);
      return i === null ? null : { t: "playIndex", i: Math.floor(i) };
    }
    default:
      return null;
  }
}

/** Check a state message on the phone. */
export function parseState(raw: unknown): RemoteState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const track = s.track === null ? null : parseTrack(s.track);
  if (s.track !== null && !track) return null;
  const queue = Array.isArray(s.queue) ? s.queue.map(parseTrack).filter((t): t is Track => t !== null).slice(0, QUEUE_SHOWN) : [];
  return {
    playing: s.playing === true,
    track,
    time: num(s.time, 0, 86400) ?? 0,
    duration: num(s.duration, 0, 86400) ?? 0,
    volume: Math.round(num(s.volume, 0, 100) ?? 0),
    shuffle: s.shuffle === true,
    repeat: s.repeat === "all" || s.repeat === "one" ? s.repeat : "off",
    current: Math.floor(num(s.current, -1, 99999) ?? -1),
    queueLength: Math.floor(num(s.queueLength, 0, 99999) ?? 0),
    queue,
    at: Date.now(),
  };
}

export function buildState(p: {
  playing: boolean;
  queue: Track[];
  current: number;
  time: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
}): Omit<RemoteState, "at"> {
  return {
    playing: p.playing,
    track: p.queue[p.current] ?? null,
    time: Math.round(p.time),
    duration: Math.round(p.duration),
    volume: p.volume,
    shuffle: p.shuffle,
    repeat: p.repeat,
    current: p.current,
    queueLength: p.queue.length,
    // The window around the current song, so the phone can show what is next.
    queue: p.queue.slice(Math.max(0, p.current), Math.max(0, p.current) + QUEUE_SHOWN),
  };
}

/** True when the PC looks offline from the phone's side. */
export function pcOffline(lastStateAt: number | null, now: number): boolean {
  return lastStateAt === null || now - lastStateAt > OFFLINE_AFTER_MS;
}

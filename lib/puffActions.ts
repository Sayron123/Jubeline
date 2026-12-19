import type { Track } from "./types";

export function clampVolume(v: number): number {
  return Math.min(100, Math.max(0, Math.round(v)));
}

/** Insert a track right after the current one. Returns the new queue and its index. */
export function insertNext(queue: Track[], current: number, track: Track): { queue: Track[]; index: number } {
  const at = current + 1;
  return { queue: [...queue.slice(0, at), track, ...queue.slice(at)], index: at };
}

/** "next" puts the track right after the current one, "end" at the back. */
export function addToQueue(queue: Track[], current: number, track: Track, position: "next" | "end"): Track[] {
  if (position === "end") return [...queue, track];
  return insertNext(queue, current, track).queue;
}

export function applyVolume(current: number, a: { set?: number; delta?: number }): number {
  if (typeof a.set === "number" && Number.isFinite(a.set)) return clampVolume(a.set);
  if (typeof a.delta === "number" && Number.isFinite(a.delta)) return clampVolume(current + a.delta);
  return current;
}

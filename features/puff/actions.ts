import type { Track } from "@/shared/lib/types";

export function clampVolume(v: number): number {
  return Math.min(100, Math.max(0, Math.round(v)));
}

export function insertNext(q: Track[], cur: number, track: Track): { queue: Track[]; index: number } {
  const at = cur + 1;
  return { queue: [...q.slice(0, at), track, ...q.slice(at)], index: at };
}

export function addToQueue(q: Track[], cur: number, track: Track, position: "next" | "end"): Track[] {
  if (position === "end") return [...q, track];
  return insertNext(q, cur, track).queue;
}

export function applyVolume(cur: number, a: { set?: number; delta?: number }): number {
  if (typeof a.set === "number" && Number.isFinite(a.set)) return clampVolume(a.set);
  if (typeof a.delta === "number" && Number.isFinite(a.delta)) return clampVolume(cur + a.delta);
  return cur;
}

import type { Track } from "@/shared/lib/types";
import { move } from "../queue/queue.ts";

export function clampVolume(v: number): number {
  return Math.min(100, Math.max(0, Math.round(v)));
}

/*
 * One song is in the queue only once. Songs are the same when their `id` is the same.
 * These functions hold that rule for the player, Puff and the phone remote.
 */

const where = (q: Track[], track: Track) => q.findIndex((t) => t.id === track.id);

/** The list without repeats. The first copy of each song stays. */
export function unique(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  return tracks.filter((t) => !seen.has(t.id) && !!seen.add(t.id));
}

/**
 * Cleans a saved queue that already has repeats. The song that is playing keeps its own place, so it
 * does not change or restart. Of any other song, the first copy stays.
 */
export function dedupeSaved(q: Track[], cur: number): { queue: Track[]; current: number } {
  const playing = q[cur]?.id;
  const seen = new Set<string>();
  const queue: Track[] = [];
  let current = -1;
  q.forEach((t, i) => {
    if (i === cur) current = queue.length;
    else if (t.id === playing || seen.has(t.id)) return;
    seen.add(t.id);
    queue.push(t);
  });
  return { queue, current };
}

/** Adds songs to the end. Songs already there, and repeats inside `tracks`, are skipped and counted. */
export function addMany(q: Track[], tracks: Track[]): { queue: Track[]; added: number; skipped: number } {
  const fresh = unique(tracks).filter((t) => where(q, t) < 0);
  return { queue: [...q, ...fresh], added: fresh.length, skipped: tracks.length - fresh.length };
}

/** What to tell the listener after adding songs. */
export function addedNotice(added: number, skipped: number): string {
  if (added === 0) return skipped > 1 ? `All ${skipped} songs are already in the queue.` : "Already in the queue.";
  const text = added === 1 ? "Added to queue." : `Added ${added} songs to queue.`;
  if (skipped === 0) return text;
  return `${text} ${skipped === 1 ? "1 was" : `${skipped} were`} already there.`;
}

/**
 * Where a played song goes. A queued song is jumped to. A new one goes right after the current one.
 * `index` is the place to play.
 */
export function insertNext(q: Track[], cur: number, track: Track): { queue: Track[]; index: number } {
  const i = where(q, track);
  if (i >= 0) return { queue: q, index: i };
  const at = cur + 1;
  return { queue: [...q.slice(0, at), track, ...q.slice(at)], index: at };
}

export type Placed = {
  queue: Track[];
  /** The current song's new place. */
  cur: number;
  /** The song as it is in the queue: use this one, not the one that was asked for. */
  item: Track;
  /** Where the song was before, or -1 when it is new. */
  from: number;
  /** Where it is now. */
  at: number;
  /** "playing": it is the current song, so nothing changed. "kept": already right after it. */
  status: "added" | "moved" | "kept" | "playing";
};

/**
 * "Next": the song goes right after the current one.
 * A new song is inserted. A queued song is moved there, and the current place follows the current song.
 */
export function placeNext(q: Track[], cur: number, track: Track): Placed {
  const from = where(q, track);
  const at = cur + 1;
  if (from < 0) {
    return { queue: [...q.slice(0, at), track, ...q.slice(at)], cur, item: track, from, at, status: "added" };
  }
  const item = q[from];
  if (from === cur) return { queue: q, cur, item, from, at: from, status: "playing" };
  if (from === at) return { queue: q, cur, item, from, at, status: "kept" };
  // Taking a song from before the current one moves the current one a step up, so it lands one place earlier.
  const to = from < cur ? cur : at;
  const r = move(q, from, to, cur);
  return { queue: r.list, cur: r.current, item, from, at: to, status: "moved" };
}

/** Where a place in the queue ends up after the song at `from` moved to `to`. */
export function followMove(index: number, from: number, to: number): number {
  if (index === from) return to;
  if (from < index && index <= to) return index - 1;
  if (to <= index && index < from) return index + 1;
  return index;
}

/** Where places stay after a new song is put in at `at`. */
export function followInsert(index: number, at: number): number {
  return index >= at ? index + 1 : index;
}

/** A song added at the end or after the current one, without repeats. For Puff's own actions. */
export function addToQueue(q: Track[], cur: number, track: Track, position: "next" | "end"): Track[] {
  if (position === "end") return addMany(q, [track]).queue;
  return placeNext(q, cur, track).queue;
}

export function applyVolume(cur: number, a: { set?: number; delta?: number }): number {
  if (typeof a.set === "number" && Number.isFinite(a.set)) return clampVolume(a.set);
  if (typeof a.delta === "number" && Number.isFinite(a.delta)) return clampVolume(cur + a.delta);
  return cur;
}

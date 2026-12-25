import type { RepeatMode } from "@/shared/lib/types";

type Args = {
  length: number;
  index: number;
  shuffle: boolean;
  repeat: RepeatMode;
  rand?: () => number;
};

export function nextIndex({ length, index, shuffle: shf, repeat: rep, rand = Math.random }: Args): number | null {
  if (length === 0) return null;
  if (rep === "one") return index >= 0 ? index : 0;
  if (shf && length > 1) {
    let n = Math.floor(rand() * (length - 1));
    if (n >= index) n += 1;
    return n;
  }
  const n = index + 1;
  if (n < length) return n;
  return rep === "all" ? 0 : null;
}

/**
 * The song to start after one that can't be played. Repeat one would only start that song again, so it moves on too.
 * @param failed - whether the song at an index already failed since a song last played
 * @returns null when no song is left to try, so the queue is not tried around and around
 */
export function skipIndex({ failed, ...args }: Args & { failed: (index: number) => boolean }): number | null {
  const repeat = args.repeat === "one" ? "all" : args.repeat;
  let n = nextIndex({ ...args, repeat });
  for (let tries = 0; n !== null && tries < args.length; tries++) {
    if (!failed(n)) return n;
    // Shuffle picks at random, so from here on it goes through the queue in order to reach every song.
    n = nextIndex({ ...args, index: n, shuffle: false, repeat: args.shuffle ? "all" : repeat });
  }
  return null;
}

export function prevIndex(history: number[], length: number, index: number): { index: number; history: number[] } | null {
  if (length === 0) return null;
  if (history.length > 0) {
    const h = history.slice();
    const i = h.pop() as number;
    return { index: Math.min(i, length - 1), history: h };
  }
  return { index: index > 0 ? index - 1 : 0, history: [] };
}

export function removeAt<T>(list: T[], index: number, cur: number): { list: T[]; current: number } {
  const next = list.filter((_, i) => i !== index);
  let c = cur;
  if (index < cur) c -= 1;
  else if (index === cur) c = Math.min(cur, next.length - 1);
  return { list: next, current: c };
}

export function move<T>(list: T[], from: number, to: number, cur: number): { list: T[]; current: number } {
  if (to < 0 || to >= list.length || from === to) return { list, current: cur };
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  let c = cur;
  if (cur === from) c = to;
  else if (from < cur && to >= cur) c -= 1;
  else if (from > cur && to <= cur) c += 1;
  return { list: next, current: c };
}

/**
 * Where the first song of `soon` ("Start next", latest first) is in the queue, or null.
 * Songs match by reference, so one that moved is still found and one that was removed is not.
 */
export function soonIndex<T>(soon: T[], list: T[]): number | null {
  for (const item of soon) {
    const i = list.indexOf(item);
    if (i >= 0) return i;
  }
  return null;
}

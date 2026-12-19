import type { RepeatMode } from "./types";

type Args = {
  length: number;
  index: number;
  shuffle: boolean;
  repeat: RepeatMode;
  rand?: () => number;
};

/** Next index to play after the current one ends or "next" is pressed. null = stop. */
export function nextIndex({ length, index, shuffle, repeat, rand = Math.random }: Args): number | null {
  if (length === 0) return null;
  if (repeat === "one") return index >= 0 ? index : 0;
  if (shuffle && length > 1) {
    let n = Math.floor(rand() * (length - 1));
    if (n >= index) n += 1;
    return n;
  }
  const n = index + 1;
  if (n < length) return n;
  return repeat === "all" ? 0 : null;
}

/** Previous index for the "back" button, following the play history first. */
export function prevIndex(history: number[], length: number, index: number): { index: number; history: number[] } | null {
  if (length === 0) return null;
  if (history.length > 0) {
    const h = history.slice();
    const i = h.pop() as number;
    return { index: Math.min(i, length - 1), history: h };
  }
  return { index: index > 0 ? index - 1 : 0, history: [] };
}

/** Keep the current track and history valid after the queue changes. */
export function removeAt<T>(list: T[], index: number, current: number): { list: T[]; current: number } {
  const next = list.filter((_, i) => i !== index);
  let c = current;
  if (index < current) c -= 1;
  else if (index === current) c = Math.min(current, next.length - 1);
  return { list: next, current: c };
}

export function move<T>(list: T[], from: number, to: number, current: number): { list: T[]; current: number } {
  if (to < 0 || to >= list.length || from === to) return { list, current };
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  let c = current;
  if (current === from) c = to;
  else if (from < current && to >= current) c -= 1;
  else if (from > current && to <= current) c += 1;
  return { list: next, current: c };
}

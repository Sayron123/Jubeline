import type { HistoryItem, Like, Playlist } from "./types";

export const HISTORY_MAX = 200;

const stamp = (x: { updatedAt?: number }) => x.updatedAt ?? 0;

/** Newest change wins. A tie goes to `remote`, which is what the server already holds. */
export function mergeNewest<T extends { updatedAt?: number }>(local: T[], remote: T[], key: (x: T) => string): T[] {
  const out = new Map<string, T>();
  for (const r of remote) out.set(key(r), r);
  for (const l of local) {
    const k = key(l);
    const r = out.get(k);
    if (!r || stamp(l) > stamp(r)) out.set(k, l);
  }
  return [...out.values()];
}

export const mergePlaylists = (local: Playlist[], remote: Playlist[]) => mergeNewest(local, remote, (p) => p.id);
export const mergeLikes = (local: Like[], remote: Like[]) => mergeNewest(local, remote, (l) => l.track.id);

/** Union of plays, newest first, one entry per (song, time). */
export function mergeHistory(local: HistoryItem[], remote: HistoryItem[]): HistoryItem[] {
  const seen = new Set<string>();
  const out: HistoryItem[] = [];
  for (const h of [...local, ...remote].sort((a, b) => b.at - a.at)) {
    const k = `${h.track.id}@${h.at}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(h);
    if (out.length >= HISTORY_MAX) break;
  }
  return out;
}

/** Items in `merged` that differ from what the server returned, i.e. what to upload. */
export function toUpload<T extends { updatedAt?: number }>(merged: T[], remote: T[], key: (x: T) => string): T[] {
  const have = new Map(remote.map((r) => [key(r), stamp(r)]));
  return merged.filter((m) => !have.has(key(m)) || stamp(m) > (have.get(key(m)) as number));
}

/** Add a play. Skips a repeat of the same song within 10 seconds. */
export function addHistory(list: HistoryItem[], item: HistoryItem): HistoryItem[] {
  const top = list[0];
  if (top && top.track.id === item.track.id && item.at - top.at < 10_000) return list;
  return [item, ...list].slice(0, HISTORY_MAX);
}

export function setLike(list: Like[], track: Like["track"], liked: boolean, now = Date.now()): Like[] {
  const rest = list.filter((l) => l.track.id !== track.id);
  return [{ track, liked, updatedAt: now }, ...rest];
}

export const isLiked = (list: Like[], id: string) => list.some((l) => l.track.id === id && l.liked);

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

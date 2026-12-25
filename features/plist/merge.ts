import { tooOld } from "./age.ts";
import { restamp } from "./picture.ts";
import type { HistoryItem, Like, Plist } from "@/shared/lib/types";

export const HISTORY_MAX = 200;

const stamp = (x: { updatedAt?: number }) => x.updatedAt ?? 0;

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

/**
 * `remote` comes without pictures: they are synced apart, by their own stamp (picture-sync.ts). So a playlist keeps
 * the picture it has here, whichever copy wins. A deleted one loses it, also when an older app deleted it. One that
 * was edited here after another device deleted it lives on, and its picture is stamped again to outlast that delete.
 */
export function mergePlaylists(local: Plist[], remote: Plist[], now = Date.now()): Plist[] {
  const mine = new Map(local.map((p) => [p.id, p]));
  const gone = new Set(remote.filter((p) => p.deleted).map((p) => p.id));
  return mergeNewest(local, remote, (p) => p.id).map((p) => {
    const had = mine.get(p.id);
    if (!had?.pictureAt) return p;
    if (had.picture && gone.has(p.id)) return { ...p, ...restamp(had, p.deleted ? undefined : had.picture, now) };
    return { ...p, picture: had.picture, pictureAt: had.pictureAt };
  });
}
export const mergeLikes = (local: Like[], remote: Like[]) => mergeNewest(local, remote, (l) => l.track.id);

/**
 * Videos made for kids stay out of the history: YouTube asks apps not to track them (Developer Policies III.E.4.j).
 * A list without one stays the same object.
 */
export const withoutKids = (list: HistoryItem[]) => (list.some((h) => h.track.kids) ? list.filter((h) => !h.track.kids) : list);

/** Ties go by song, so that two copies of one entry end up side by side. */
const newest = (a: HistoryItem, b: HistoryItem) => b.at - a.at || a.track.id.localeCompare(b.track.id);

/**
 * Joins two histories, newest first. A song in a row counts as one listen and keeps its first
 * time, as addHistory does. That is what lets two devices agree and clears repeats saved earlier.
 */
export function mergeHistory(local: HistoryItem[], remote: HistoryItem[]): HistoryItem[] {
  const out: HistoryItem[] = [];
  for (const h of withoutKids([...local, ...remote]).sort(newest)) {
    const last = out.at(-1);
    // The first time, with the newest details of the song.
    if (last?.track.id === h.track.id) out[out.length - 1] = (last.track.checked ?? 0) > (h.track.checked ?? 0) ? { ...h, track: last.track } : h;
    else if (out.length >= HISTORY_MAX) break;
    else out.push(h);
  }
  return out;
}

export function toUpload<T extends { updatedAt?: number }>(merged: T[], remote: T[], key: (x: T) => string): T[] {
  const have = new Map(remote.map((r) => [key(r), stamp(r)]));
  return merged.filter((m) => !have.has(key(m)) || stamp(m) > (have.get(key(m)) as number));
}

export const historyKey = (h: HistoryItem) => `${h.track.id}@${h.at}`;

/**
 * The entries to upload. One that YouTube was not asked about yet waits, as it may be made for kids. So does one with
 * details that are too old to keep on the server.
 * @param sent - what the server has, with when each song was last checked
 */
export const historyToSend = (list: HistoryItem[], sent: Map<string, number>, now = Date.now()) =>
  withoutKids(list).filter((h) => h.track.checked !== undefined && !tooOld(h.track, now) && (sent.get(historyKey(h)) ?? -1) < h.track.checked);

/** Whether an entry is only on this device, because it still waits for that answer. */
export const historyWaits = (list: HistoryItem[], sent: Map<string, number>, now = Date.now()) =>
  list.some((h) => (h.track.checked === undefined || tooOld(h.track, now)) && !sent.has(historyKey(h)));

/** Logs a song once until a different song plays, however long it loops. */
export function addHistory(list: HistoryItem[], item: HistoryItem): HistoryItem[] {
  if (item.track.kids || list[0]?.track.id === item.track.id) return list;
  return [item, ...list].slice(0, HISTORY_MAX);
}

export function setLike(list: Like[], track: Like["track"], liked: boolean, now = Date.now()): Like[] {
  const rest = list.filter((l) => l.track.id !== track.id);
  return [{ track, liked, updatedAt: now }, ...rest];
}

export const isLiked = (list: Like[], id: string) => list.some((l) => l.track.id === id && l.liked);

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

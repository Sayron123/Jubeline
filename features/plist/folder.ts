import { restamp } from "./picture.ts";
import type { Plist, Track } from "@/shared/lib/types";

/** The database refuses a playlist with more songs than this. */
export const PLIST_MAX = 2000;

/**
 * Songs from `more` that can still join a playlist holding `have`.
 * `skipped` counts songs already there, `over` counts songs past PLIST_MAX.
 */
export function pickNew(have: Track[], more: Track[]): { fresh: Track[]; skipped: number; over: number } {
  const ids = new Set(have.map((t) => t.id));
  const all = more.filter((t) => !ids.has(t.id) && ids.add(t.id));
  const fresh = all.slice(0, Math.max(0, PLIST_MAX - have.length));
  return { fresh, skipped: more.length - all.length, over: all.length - fresh.length };
}

/** A new playlist. It may start empty, and each song goes in once. */
export function makeList(name: string, tracks: Track[] = [], now = Date.now()): Plist {
  return { id: crypto.randomUUID(), name: name.trim().slice(0, 60), tracks: pickNew([], tracks).fresh, updatedAt: now };
}

/**
 * A name no live playlist uses, compared without case. A taken name gets " (2)", " (3)" and so on,
 * shortened so it stays within 60 characters. Deleted playlists do not hold their names.
 */
export function freeName(all: Plist[], name: string): string {
  const base = name.trim().slice(0, 60) || "Untitled";
  const taken = new Set(all.filter((p) => !p.deleted).map((p) => p.name.trim().toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const tail = ` (${n})`;
    const next = base.slice(0, 60 - tail.length).trimEnd() + tail;
    if (!taken.has(next.toLowerCase())) return next;
  }
}

/** Adds a new playlist under a free name. Existing playlists are never changed. */
export function addNewList(all: Plist[], name: string, tracks: Track[], now = Date.now()): { all: Plist[]; made: Plist } {
  const made = makeList(freeName(all, name), tracks, now);
  return { all: [...all, made], made };
}

/**
 * Changes one playlist and stamps it for sync. The stamp always goes up, because sync keeps
 * the newest copy: with a clock behind another device's, the change would otherwise be lost.
 */
export function editList(all: Plist[], id: string, edit: (pl: Plist) => Partial<Plist>, now = Date.now()): Plist[] {
  return all.map((pl) =>
    pl.id === id ? { ...pl, ...edit(pl), updatedAt: Math.max(now, (pl.updatedAt ?? 0) + 1) } : pl,
  );
}

/** Adds songs at the end. The list comes back unchanged when every song is already there. */
export function addSongs(all: Plist[], id: string, tracks: Track[], now = Date.now()): Plist[] {
  const pl = all.find((p) => p.id === id);
  if (!pl) return all;
  const { fresh } = pickNew(pl.tracks, tracks);
  return fresh.length ? editList(all, id, () => ({ tracks: [...pl.tracks, ...fresh] }), now) : all;
}

/** Removes the song at one position. */
export function dropSong(all: Plist[], id: string, at: number, now = Date.now()): Plist[] {
  return editList(all, id, (pl) => ({ tracks: pl.tracks.filter((_, i) => i !== at) }), now);
}

/**
 * Keeps an empty marker, so that sync deletes the playlist on other devices too. Its picture is always marked as
 * removed: the server can have one that this device has not loaded yet.
 */
export function dropList(all: Plist[], id: string, now = Date.now()): Plist[] {
  return editList(all, id, (pl) => ({ tracks: [], deleted: true, ...restamp(pl, undefined, now) }), now);
}

export const songs = (n: number) => n + (n === 1 ? " song" : " songs");

/** What to say after adding `tracks` to `pl`, given `pl` as it was before. */
export function addedNote(pl: Plist, tracks: Track[]): string {
  const { fresh, skipped, over } = pickNew(pl.tracks, tracks);
  const name = `“${pl.name}”`;
  if (over) return `${name} is full at ${PLIST_MAX} songs. Added ${fresh.length} of ${fresh.length + over}.`;
  if (!fresh.length) return tracks.length === 1 ? `Already in ${name}.` : `All of these songs are already in ${name}.`;
  const added = tracks.length === 1 ? `Added to ${name}.` : `Added ${songs(fresh.length)} to ${name}.`;
  return skipped ? `${added} Skipped ${skipped} already there.` : added;
}

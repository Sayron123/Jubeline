import type { SupabaseClient } from "@supabase/supabase-js";
import { check } from "../../shared/lib/problem.ts";
import { UUID } from "./merge.ts";
import { isPicture, type Got } from "./picture.ts";
import type { Plist } from "@/shared/lib/types";

/*
 * Pictures travel apart from the playlists, in requests of their own:
 * - A pull asks only when each picture changed, and then loads the changed ones. Playlists are pulled every minute.
 * - A database without the picture columns refuses only these requests, so playlists sync as before.
 * - Changing songs never sends a picture, so neither an older app nor a stale copy can overwrite one.
 */

/** When each picture on the server last changed. */
export type Stamps = Map<string, number>;

/** Pictures per request, about 160 KB at most, so that a slow connection gets each part in time. */
export const BATCH = 4;

/** The database has no picture columns: supabase/migrations/20261224120000_playlist_picture.sql did not run yet. */
const noColumns = (error: { code?: string } | null) => error?.code === "42703" || error?.code === "PGRST204";

/** Null while the database can't hold pictures. */
export async function fetchStamps(sb: SupabaseClient): Promise<Stamps | null> {
  const res = await sb.from("playlists").select("id,picture_at").not("picture_at", "is", null).limit(500);
  if (noColumns(res.error)) return null;
  check(res);
  return new Map((res.data ?? []).map((r) => [r.id as string, Date.parse(r.picture_at as string) || 0]));
}

/** Playlists whose picture changed on another device, in groups to load together. */
export function stale(all: Plist[], stamps?: Stamps | null): string[][] {
  const ids = all.filter((p) => !p.deleted && (stamps?.get(p.id) ?? 0) > (p.pictureAt ?? 0)).map((p) => p.id);
  return Array.from({ length: Math.ceil(ids.length / BATCH) }, (_, i) => ids.slice(i * BATCH, (i + 1) * BATCH));
}

/** A picture that is not in the expected form counts as none. */
export async function fetchPictures(sb: SupabaseClient, ids: string[]): Promise<Got[]> {
  const res = await sb.from("playlists").select("id,picture,picture_at").in("id", ids);
  check(res);
  return (res.data ?? []).map((r) => ({
    id: r.id as string,
    at: Date.parse(r.picture_at as string) || 0,
    picture: isPicture(r.picture) ? r.picture : undefined,
  }));
}

/** Playlists whose picture changed on this device and is not on the server yet. */
export const unsent = (all: Plist[], stamps?: Stamps | null): Plist[] =>
  stamps ? all.filter((p) => UUID.test(p.id) && (p.pictureAt ?? 0) > (stamps.get(p.id) ?? 0)) : [];

/**
 * Sends one changed or removed picture. The playlist itself must be on the server already.
 * A picture that changed later on another device stays.
 *
 * @returns false while the database can't hold pictures
 */
export async function pushPicture(sb: SupabaseClient, pl: Plist): Promise<boolean> {
  const at = new Date(pl.pictureAt ?? 0).toISOString();
  const res = await sb
    .from("playlists")
    .update({ picture: pl.picture ?? null, picture_at: at })
    .eq("id", pl.id)
    .or(`picture_at.is.null,picture_at.lt."${at}"`);
  if (noColumns(res.error)) return false;
  check(res);
  return true;
}

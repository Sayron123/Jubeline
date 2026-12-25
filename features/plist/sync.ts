import type { SupabaseClient } from "@supabase/supabase-js";
import { bare, tooOld } from "./age.ts";
import { UUID } from "./merge.ts";
import { check } from "../../shared/lib/problem.ts";
import type { HistoryItem, Like, Plist, Track } from "@/shared/lib/types";

export type Remote = { playlists: Plist[]; likes: Like[]; history: HistoryItem[] };

const ms = (iso: string) => {
  const n = Date.parse(iso);
  return Number.isFinite(n) ? n : 0;
};

const isTrack = (t: unknown): t is Track =>
  !!t && typeof t === "object" && typeof (t as Track).id === "string" && typeof (t as Track).title === "string";

export async function fetchRemote(sb: SupabaseClient): Promise<Remote> {
  const [pl, lk, hs] = await Promise.all([
    sb.from("playlists").select("id,name,tracks,deleted,updated_at").limit(500),
    sb.from("likes").select("track,liked,updated_at").limit(5000),
    sb.from("history").select("track,played_at").order("played_at", { ascending: false }).limit(200),
  ]);
  [pl, lk, hs].forEach(check);
  return {
    playlists: (pl.data ?? []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      tracks: Array.isArray(r.tracks) ? (r.tracks as unknown[]).filter(isTrack) : [],
      deleted: Boolean(r.deleted),
      updatedAt: ms(r.updated_at as string),
    })),
    likes: (lk.data ?? []).filter((r) => isTrack(r.track)).map((r) => ({ track: r.track as Track, liked: Boolean(r.liked), updatedAt: ms(r.updated_at as string) })),
    history: (hs.data ?? []).filter((r) => isTrack(r.track)).map((r) => ({ track: r.track as Track, at: ms(r.played_at as string) })),
  };
}

/** Details that are too old stay off the server: only the video ID goes there, until YouTube was asked again. */
const sendable = (t: Track) => (tooOld(t) ? bare(t.id) : t);

export async function pushPlaylists(sb: SupabaseClient, list: Plist[]) {
  const rows = list.filter((p) => UUID.test(p.id)).map((p) => ({
    id: p.id,
    name: p.name.slice(0, 60) || "Untitled",
    tracks: p.tracks.slice(0, 2000).map(sendable),
    deleted: Boolean(p.deleted),
    updated_at: new Date(p.updatedAt ?? Date.now()).toISOString(),
  }));
  if (rows.length === 0) return;
  check(await sb.from("playlists").upsert(rows, { onConflict: "id" }));
}

export async function pushLikes(sb: SupabaseClient, list: Like[]) {
  const rows = list.filter((l) => /^[A-Za-z0-9_-]{11}$/.test(l.track.id)).map((l) => ({
    video_id: l.track.id,
    track: sendable(l.track),
    liked: l.liked,
    updated_at: new Date(l.updatedAt).toISOString(),
  }));
  if (rows.length === 0) return;
  check(await sb.from("likes").upsert(rows, { onConflict: "user_id,video_id" }));
}

export async function pushHistory(sb: SupabaseClient, list: HistoryItem[]) {
  const rows = list.filter((h) => /^[A-Za-z0-9_-]{11}$/.test(h.track.id)).map((h) => ({
    video_id: h.track.id,
    track: h.track,
    played_at: new Date(h.at).toISOString(),
  }));
  if (rows.length === 0) return;
  check(await sb.from("history").upsert(rows, { onConflict: "user_id,video_id,played_at" }));
}

/** Deletes every play of these videos. Needs supabase/migrations/20261225120000_history_delete.sql. */
export async function dropHistory(sb: SupabaseClient, ids: string[]) {
  if (ids.length) check(await sb.from("history").delete().in("video_id", ids));
}

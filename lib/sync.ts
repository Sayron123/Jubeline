import type { SupabaseClient } from "@supabase/supabase-js";
import { UUID } from "./merge";
import type { HistoryItem, Like, Playlist, Track } from "./types";

// Reads and writes the signed-in user's library. Row-level security keeps every
// query inside the user's own rows, so no user id is sent from here.

export type Remote = { playlists: Playlist[]; likes: Like[]; history: HistoryItem[] };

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
  const err = pl.error ?? lk.error ?? hs.error;
  if (err) throw new Error(err.message);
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

export async function pushPlaylists(sb: SupabaseClient, list: Playlist[]) {
  const rows = list.filter((p) => UUID.test(p.id)).map((p) => ({
    id: p.id,
    name: p.name.slice(0, 60) || "Untitled",
    tracks: p.tracks.slice(0, 2000),
    deleted: Boolean(p.deleted),
    updated_at: new Date(p.updatedAt ?? Date.now()).toISOString(),
  }));
  if (rows.length === 0) return;
  const { error } = await sb.from("playlists").upsert(rows, { onConflict: "id" });
  if (error) throw new Error(error.message);
}

export async function pushLikes(sb: SupabaseClient, list: Like[]) {
  const rows = list.filter((l) => /^[A-Za-z0-9_-]{11}$/.test(l.track.id)).map((l) => ({
    video_id: l.track.id,
    track: l.track,
    liked: l.liked,
    updated_at: new Date(l.updatedAt).toISOString(),
  }));
  if (rows.length === 0) return;
  const { error } = await sb.from("likes").upsert(rows, { onConflict: "user_id,video_id" });
  if (error) throw new Error(error.message);
}

export async function pushHistory(sb: SupabaseClient, list: HistoryItem[]) {
  const rows = list.filter((h) => /^[A-Za-z0-9_-]{11}$/.test(h.track.id)).map((h) => ({
    video_id: h.track.id,
    track: h.track,
    played_at: new Date(h.at).toISOString(),
  }));
  if (rows.length === 0) return;
  const { error } = await sb.from("history").upsert(rows, { onConflict: "user_id,video_id,played_at", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

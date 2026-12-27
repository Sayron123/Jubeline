import type { SupabaseClient } from "@supabase/supabase-js";
import { check } from "../../shared/lib/problem.ts";
import { ROWS, fit } from "./follow.ts";
import { isChannel } from "./news.ts";
import type { Follow } from "@/shared/lib/types";

/** The database has no table for this yet: supabase/migrations/20261227120000_follows.sql did not run. */
const noTable = (error: { code?: string } | null) => error?.code === "PGRST205" || error?.code === "42P01";

/** Null while the database can't hold followed artists. The rest of the library syncs as before then. */
export async function fetchFollows(sb: SupabaseClient): Promise<Follow[] | null> {
  const res = await sb.from("follows").select("channel_id,name,thumb,checked_at,following,updated_at").limit(ROWS);
  if (noTable(res.error)) return null;
  check(res);
  return (res.data ?? [])
    .filter((r) => isChannel(r.channel_id))
    .map((r) => ({
      id: r.channel_id as string,
      name: r.name as string,
      thumb: r.thumb as string,
      checked: r.checked_at ? Date.parse(r.checked_at as string) : undefined,
      following: Boolean(r.following),
      updatedAt: Date.parse(r.updated_at as string) || 0,
    }));
}

export async function pushFollows(sb: SupabaseClient, list: Follow[]) {
  if (!list.length) return;
  const rows = list.map((f) => fit(f)).map((f) => ({
    channel_id: f.id,
    name: f.name.slice(0, 200),
    thumb: f.thumb.slice(0, 500),
    checked_at: f.checked === undefined ? null : new Date(f.checked).toISOString(),
    following: f.following,
    updated_at: new Date(f.updatedAt).toISOString(),
  }));
  check(await sb.from("follows").upsert(rows, { onConflict: "user_id,channel_id" }));
}

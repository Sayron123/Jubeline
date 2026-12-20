import type { SupabaseClient } from "@supabase/supabase-js";

export async function createPairCode(sb: SupabaseClient): Promise<{ code: string; expiresAt: number } | { error: string }> {
  const { data, error: err } = await sb.rpc("create_pair_code");
  if (err) return { error: err.message };
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.pair_code) return { error: "No code came back." };
  return { code: String(row.pair_code), expiresAt: Date.parse(row.pair_expires_at) || Date.now() + 5 * 60_000 };
}

const PROBLEMS: Record<string, string> = {
  invalid: "That code is wrong or expired. Make a new one on the PC.",
  locked: "Too many wrong tries. Wait a few minutes.",
  own_account: "That code is from your own login. Sign in with Google here instead.",
  sign_in: "Could not start a guest session. Try again.",
};

export async function claimPairCode(sb: SupabaseClient, code: string): Promise<{ owner: string } | { error: string }> {
  const { data, error: err } = await sb.rpc("claim_pair_code", { p_code: code });
  if (err) return { error: err.message };
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.owner_id) return { owner: String(row.owner_id) };
  return { error: PROBLEMS[row?.problem as string] ?? "Pairing failed." };
}

export async function unpairAll(sb: SupabaseClient): Promise<string | null> {
  const { error: err } = await sb.from("remote_links").delete().neq("guest", "00000000-0000-0000-0000-000000000000");
  return err ? err.message : null;
}

export async function pairedOwner(sb: SupabaseClient, me: string): Promise<string | null> {
  const { data } = await sb.from("remote_links").select("owner").eq("guest", me).order("created_at", { ascending: false }).limit(1);
  return data?.[0]?.owner ? String(data[0].owner) : null;
}

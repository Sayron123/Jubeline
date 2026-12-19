import { getSupabase } from "./supabase";

/** Authorization header for our own API routes, so the server can count your own daily allowance. */
export async function authHeaders(): Promise<Record<string, string>> {
  try {
    const sb = getSupabase();
    const { data } = (await sb?.auth.getSession()) ?? { data: null };
    const t = data?.session?.access_token;
    return t ? { authorization: `Bearer ${t}` } : {};
  } catch {
    return {};
  }
}

import { getSupabase } from "./supabase";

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

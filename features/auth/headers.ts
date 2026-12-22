import { getSupabase } from "./supabase";
import { readKey } from "./keys";
import { encrypted } from "@/shared/lib/site";

export async function authHeaders(puff = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  try {
    const sb = getSupabase();
    const { data } = (await sb?.auth.getSession()) ?? { data: null };
    const t = data?.session?.access_token;
    if (t) headers.authorization = "Bearer " + t;
  } catch {}
  for (const kind of ["youtube", "gemini"] as const) {
    if (kind === "gemini" && !puff) continue;
    const key = await readKey(kind);
    if (!key) continue;
    if (!encrypted()) throw new Error("Personal API keys require HTTPS.");
    headers["x-" + kind + "-key"] = key;
  }
  return headers;
}

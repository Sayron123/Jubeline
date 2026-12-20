import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const data = typeof document !== "undefined" ? document.documentElement.dataset : undefined;
const URL = data?.sb ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = data?.pub ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  if (typeof window === "undefined" || !URL || !KEY) {
    return (client = null);
  }
  client = createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
    realtime: { params: { eventsPerSecond: 10 } },
  });
  return client;
}

export const supabaseConfigured = Boolean(URL && KEY);

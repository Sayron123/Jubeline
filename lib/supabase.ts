import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Browser client. The URL and publishable (anon) key are meant to be public:
// row-level security in supabase/migrations decides what each login can touch.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | null | undefined;

/** null when Supabase is not configured: the app then runs on localStorage only. */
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

import { createClient } from "@supabase/supabase-js";

export async function DELETE(req: Request) {
  const token = /^Bearer ([\w.-]+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return new Response(null, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const pub = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !pub || !key) return new Response(null, { status: 503 });

  const opts = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
  try {
    const sb = createClient(url, pub, { ...opts, accessToken: async () => token });
    const { data: id, error: err } = await sb.rpc("active_account");
    if (err || !id || typeof id !== "string") return new Response(null, { status: 403 });
    if (req.headers.get("x-confirm-delete") !== id) return new Response(null, { status: 409 });

    const admin = createClient(url, key, opts);
    const res = await admin.auth.admin.deleteUser(id, false);
    return new Response(null, { status: res.error ? 502 : 204 });
  } catch {
    return new Response(null, { status: 502 });
  }
}

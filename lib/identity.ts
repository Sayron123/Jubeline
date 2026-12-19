import { sharedStoreEnabled } from "./store.ts";

// Who is asking? Signed-in users get their own daily allowance. Everyone else
// (no login, or a code-paired phone's guest session) shares a smaller allowance
// per network address. IP addresses are hashed before they are used as a key.

export type Who = { key: string; kind: "user" | "guest" };

const TTL_MS = 60_000;
const verified = new Map<string, { id: string | null; exp: number }>();

function conf() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && anon ? { url: url.replace(/\/$/, ""), anon } : null;
}

/** Ask Supabase Auth who a token belongs to. null for a bad token or an anonymous guest session. */
export async function verifyToken(token: string): Promise<string | null> {
  const hit = verified.get(token);
  if (hit && hit.exp > Date.now()) return hit.id;
  const c = conf();
  if (!c) return null;
  let id: string | null = null;
  try {
    const res = await fetch(`${c.url}/auth/v1/user`, {
      headers: { apikey: c.anon, authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const u = (await res.json()) as { id?: string; is_anonymous?: boolean };
      id = u.id && !u.is_anonymous ? u.id : null;
    }
  } catch {
    return null; // can't tell: treat as a guest, and try again next time
  }
  if (verified.size > 500) verified.clear();
  verified.set(token, { id, exp: Date.now() + TTL_MS });
  return id;
}

async function hashIp(ip: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`jubeline:${ip}`));
  return Array.from(new Uint8Array(buf).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** null when per-person limits are off (Supabase not set up): only the global caps apply. */
export async function whoIs(req: Request): Promise<Who | null> {
  if (!sharedStoreEnabled()) return null;
  const auth = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+([\w.-]{20,4000})$/.exec(auth);
  if (m) {
    const id = await verifyToken(m[1]);
    if (id) return { key: `u:${id}`, kind: "user" };
  }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  return { key: `g:${await hashIp(ip)}`, kind: "guest" };
}

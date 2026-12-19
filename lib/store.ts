import { DailyCap, TtlCache, pacificDay } from "./quota.ts";

// Server-side counters and caches. They live in Supabase (tables api_usage and
// api_cache, reached with the service role key) so every Vercel instance shares
// one count. If Supabase is not configured, slow, or paused, each instance falls
// back to its own memory: the app keeps working, only the sharing is lost.

const TIMEOUT_MS = 2500;
const BACKOFF_MS = 30_000;

const breaker = { until: 0 };

function conf(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/$/, ""), key } : null;
}

export function sharedStoreEnabled(): boolean {
  return conf() !== null;
}

/** One RPC call. Returns undefined when Supabase can't be used right now. */
async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T | undefined> {
  const c = conf();
  if (!c || Date.now() < breaker.until) return undefined;
  try {
    const res = await fetch(`${c.url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: c.key, authorization: `Bearer ${c.key}` },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(String(res.status));
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
  } catch {
    breaker.until = Date.now() + BACKOFF_MS;
    return undefined;
  }
}

/** Daily budget that resets at midnight Pacific, shared across instances. */
export class SharedCap {
  private readonly mem: DailyCap;
  private readonly name: string;
  private readonly cap: number;
  private readonly clock: () => Date;
  private known: { left: number; at: number } | null = null;

  constructor(name: string, cap: number, clock: () => Date = () => new Date()) {
    this.name = name;
    this.cap = cap;
    this.clock = clock;
    this.mem = new DailyCap(cap, clock);
  }

  private day() {
    return pacificDay(this.clock());
  }

  private note(left: number) {
    this.known = { left: Math.max(0, left), at: Date.now() };
  }

  /** Reserve one call. false when today's cap is used up. */
  async take(): Promise<boolean> {
    const used = await rpc<number>("take_daily", { p_name: this.name, p_day: this.day(), p_cap: this.cap });
    if (typeof used === "number") {
      this.note(used < 0 ? 0 : this.cap - used);
      return used >= 0;
    }
    const ok = this.mem.take();
    this.note(this.mem.remaining);
    return ok;
  }

  /** The provider itself said its quota is gone: stop until reset. */
  async lock(): Promise<void> {
    this.mem.lock();
    this.note(0);
    await rpc("lock_daily", { p_name: this.name, p_day: this.day(), p_cap: this.cap });
  }

  /** Calls left today. Reads the shared count, at most once every 10 seconds. */
  async remaining(): Promise<number> {
    if (this.known && Date.now() - this.known.at < 10_000) return this.known.left;
    const used = await rpc<number>("get_daily", { p_name: this.name, p_day: this.day() });
    if (typeof used === "number") {
      this.note(this.cap - used);
      return this.known!.left;
    }
    return this.mem.remaining;
  }
}

/** Cache that keeps results in memory and in Supabase. */
export class SharedCache<T> {
  private readonly mem: TtlCache<T>;
  private readonly kind: string;
  private readonly ttlSeconds: number;

  constructor(kind: string, ttlSeconds: number, maxEntries = 500) {
    this.kind = kind;
    this.ttlSeconds = ttlSeconds;
    // Memory copy lives a little shorter than the shared one.
    this.mem = new TtlCache<T>(Math.min(ttlSeconds, 3600) * 1000, maxEntries);
  }

  async get(key: string): Promise<T | undefined> {
    const local = this.mem.get(key);
    if (local !== undefined) return local;
    const remote = await rpc<T | null>("cache_get", { p_kind: this.kind, p_key: key.slice(0, 200) });
    if (remote !== undefined && remote !== null) {
      this.mem.set(key, remote);
      return remote;
    }
    return undefined;
  }

  async set(key: string, value: T): Promise<void> {
    this.mem.set(key, value);
    await rpc("cache_put", { p_kind: this.kind, p_key: key.slice(0, 200), p_value: value, p_ttl_seconds: this.ttlSeconds });
  }
}

/** Test helper: forget a Supabase failure. */
export function resetBreaker() {
  breaker.until = 0;
}

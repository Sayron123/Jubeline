import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { SharedCache, SharedCap, resetBreaker } from "./store.ts";

const realFetch = globalThis.fetch;
type Call = { fn: string; args: Record<string, unknown>; headers: Record<string, string> };
let calls: Call[] = [];

function fakeSupabase(handler: (fn: string, args: Record<string, unknown>) => unknown | Error) {
  calls = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const fn = String(url).split("/rpc/")[1];
    const args = JSON.parse(String(init.body));
    calls.push({ fn, args, headers: init.headers as Record<string, string> });
    const out = handler(fn, args);
    if (out instanceof Error) throw out;
    return new Response(JSON.stringify(out), { status: 200 });
  }) as typeof fetch;
}

beforeEach(() => {
  globalThis.fetch = realFetch;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
  resetBreaker();
});

test("cap counts in Supabase with the Pacific day and the service key", async () => {
  let used = 0;
  fakeSupabase((fn) => (fn === "take_daily" ? (used < 2 ? ++used : -1) : used));
  const cap = new SharedCap("t", 2, () => new Date("2026-12-19T10:00:00Z"));
  assert.equal(await cap.take(), true);
  assert.equal(await cap.take(), true);
  assert.equal(await cap.take(), false);
  assert.deepEqual(calls[0].args, { p_name: "t", p_day: "2026-12-19", p_cap: 2 });
  assert.equal(calls[0].headers.apikey, "service-key");
  assert.equal(await cap.remaining(), 0);
});

test("two instances share one count", async () => {
  let used = 0;
  fakeSupabase(() => (used < 3 ? ++used : -1));
  const a = new SharedCap("s", 3);
  const b = new SharedCap("s", 3);
  assert.deepEqual([await a.take(), await b.take(), await a.take(), await b.take()], [true, true, true, false]);
});

test("falls back to memory when Supabase is down, and stops trying for a while", async () => {
  fakeSupabase(() => new Error("paused"));
  const cap = new SharedCap("m", 2);
  assert.equal(await cap.take(), true);
  assert.equal(await cap.take(), true);
  assert.equal(await cap.take(), false);
  assert.equal(calls.length, 1); // breaker: only the first call went out
  assert.equal(await cap.remaining(), 0);
});

test("works with no Supabase settings at all", async () => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  fakeSupabase(() => 1);
  const cap = new SharedCap("n", 1);
  assert.equal(await cap.take(), true);
  assert.equal(await cap.take(), false);
  assert.equal(calls.length, 0);
});

test("lock stops the cap for the day", async () => {
  fakeSupabase(() => 1);
  const cap = new SharedCap("l", 90);
  await cap.lock();
  assert.equal(calls[0].fn, "lock_daily");
  assert.equal(await cap.remaining(), 0);
});

test("cache reads memory first, then Supabase, and writes both", async () => {
  const shared = new Map<string, unknown>();
  fakeSupabase((fn, a) => {
    if (fn === "cache_put") shared.set(String(a.p_key), a.p_value);
    return fn === "cache_get" ? (shared.get(String(a.p_key)) ?? null) : null;
  });
  const one = new SharedCache<number[]>("search", 60);
  await one.set("q", [1, 2]);
  assert.equal(calls.at(-1)?.args.p_ttl_seconds, 60);
  const other = new SharedCache<number[]>("search", 60); // a second server instance
  assert.deepEqual(await other.get("q"), [1, 2]);
  const before = calls.length;
  assert.deepEqual(await other.get("q"), [1, 2]);
  assert.equal(calls.length, before); // now served from memory
  assert.equal(await other.get("missing"), undefined);
});

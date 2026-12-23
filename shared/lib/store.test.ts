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
  assert.equal(calls.length, 1);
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
  const other = new SharedCache<number[]>("search", 60);
  assert.deepEqual(await other.get("q"), [1, 2]);
  const before = calls.length;
  assert.deepEqual(await other.get("q"), [1, 2]);
  assert.equal(calls.length, before);
  assert.equal(await other.get("missing"), undefined);
});

test("a lock read fresh sees what another instance wrote; plain get keeps its memory", async () => {
  const rows = new Map<string, unknown>();
  fakeSupabase((fn, args) => {
    const k = `${args.p_kind}/${args.p_key}`;
    if (fn === "cache_put") {
      rows.set(k, args.p_value);
      return null;
    }
    if (fn === "cache_get") return rows.has(k) ? rows.get(k) : null;
    return null;
  });
  const a = new SharedCache<number>("lock", 60);
  const b = new SharedCache<number>("lock", 60);
  await a.set("me", 1000); // a chat starts on instance a
  assert.equal(await b.getFresh("me"), 1000); // b sees it
  await b.set("me", 0); // Stop reaches instance b
  assert.equal(await a.getFresh("me"), 0); // a is free at once
  assert.equal(await a.get("me"), 0);
  await a.set("me", 2000); // a new chat starts on a
  assert.equal(await b.getFresh("me"), 2000); // b does not let a second one start
  // Caches keep reading memory first, as before.
  await b.set("song", 1);
  await a.set("song", 2);
  assert.equal(await b.get("song"), 1);
});

test("a fresh read falls back to this instance's memory when the store is down", async () => {
  fakeSupabase(() => new Error("paused"));
  const c = new SharedCache<number>("lock-down", 60);
  await c.set("me", 5);
  assert.equal(await c.getFresh("me"), 5);
});

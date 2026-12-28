import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { Who } from "../../auth/identity.ts";
import { searchTracks, usedUp } from "./search.ts";
import { leftToday, personCap, searchCache, searchCap, searchesLeft } from "../../../shared/lib/server.ts";
import { resetBreaker } from "../../../shared/lib/store.ts";

const guest = (n: number): Who => ({ kind: "guest", key: `g:search-${n}` });
const user = (n: number): Who => ({ kind: "user", key: `u:search-${n}` });

/** YouTube and the shared store, both fake. Without `store`, only this process's memory is used. */
function fake(ctx: TestContext, { store = false, youtube }: { store?: boolean; youtube?: () => Response } = {}) {
  const before = { ...process.env };
  process.env.YOUTUBE_API_KEY = "test-placeholder";
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.SUPABASE_URL = store ? "https://store.test" : "";
  process.env.SUPABASE_SERVICE_ROLE_KEY = store ? "test-service-key" : "";
  resetBreaker();
  ctx.after(() => {
    process.env = before;
  });
  const seen = { youtube: [] as URL[], saved: [] as Record<string, unknown>[], keys: [] as (string | null)[] };
  ctx.mock.method(globalThis, "fetch", async (input: string | URL, opts: RequestInit = {}) => {
    const url = new URL(input);
    if (url.hostname === "www.googleapis.com") {
      seen.youtube.push(url);
      seen.keys.push(new Headers(opts.headers).get("x-goog-api-key"));
      return youtube?.() ?? Response.json({ items: [{ id: { videoId: "12345678901" }, snippet: { title: "Song" } }] });
    }
    if (url.pathname.endsWith("/cache_put")) seen.saved.push(JSON.parse(String(opts.body)));
    return Response.json(url.pathname.endsWith("/take_daily") ? 1 : null);
  });
  return seen;
}

test("the same search by different people, typed in different ways, asks YouTube once", async (ctx) => {
  const seen = fake(ctx);
  const first = await searchTracks("Beyoncé Halo", guest(1));
  assert.ok(first.ok && !first.cached);
  for (const [i, typed] of ["beyoncé halo", "  BEYONCÉ   halo ", "Beyonce\u0301 Halo"].entries()) {
    const again = await searchTracks(typed, user(i));
    assert.ok(again.ok && again.cached, typed);
    assert.deepEqual(again.results, first.results);
    assert.equal(await personCap("search", user(i)).remaining(), 10, "a saved result costs the person nothing");
  }
  assert.equal(seen.youtube.length, 1);
  assert.deepEqual(seen.keys, ["test-placeholder"]);
  assert.ok(!seen.youtube[0].href.includes("test-placeholder"), "the key stays out of the address");
});

test("the shared cache keeps the words and the results for a week, never who asked", async (ctx) => {
  const seen = fake(ctx, { store: true });
  await searchTracks("who asked this", user(7));
  assert.equal(seen.saved.length, 1);
  const { p_kind, p_key, p_ttl_seconds, p_value } = seen.saved[0];
  assert.deepEqual([p_kind, p_key, p_ttl_seconds], ["search", "who asked this", 7 * 24 * 60 * 60]);
  assert.ok(Number(p_ttl_seconds) <= 30 * 24 * 60 * 60, "YouTube allows at most 30 days");
  assert.ok(!JSON.stringify([p_key, p_value]).includes("u:search-7"));
});

test("an empty answer is not kept", async (ctx) => {
  let items: object[] = [];
  const seen = fake(ctx, { youtube: () => Response.json({ items }) });
  assert.deepEqual(await searchTracks("out tomorrow", null), { ok: true, results: [], cached: false });
  items = [{ id: { videoId: "12345678901" }, snippet: { title: "Song" } }];
  const next = await searchTracks("out tomorrow", null);
  assert.ok(next.ok && next.results.length === 1);
  assert.equal(seen.youtube.length, 2);
});

test("a person's limit stops them before the shared one, and others go on", async (ctx) => {
  const seen = fake(ctx);
  const shared = ctx.mock.method(searchCap, "take", async () => true);
  ctx.mock.method(searchCap, "remaining", async () => 45);
  for (let i = 0; i < 10; i++) assert.ok((await searchTracks(`fair ${i}`, user(20))).ok);
  assert.deepEqual(await searchTracks("fair 10", user(20)), { ok: false, reason: "user_cap" });
  assert.equal(shared.mock.callCount(), 10, "a refused search takes nothing from the others");
  assert.ok((await searchTracks("fair 0", user(20))).ok, "saved results still work");
  for (let i = 0; i < 5; i++) assert.ok((await searchTracks(`guest ${i}`, guest(20))).ok);
  assert.deepEqual(await searchTracks("guest 5", guest(20)), { ok: false, reason: "user_cap" });
  assert.equal(seen.youtube.length, 15);
});

test("while more than half of the day is left, an account gets 30 searches and a guest still 5", async (ctx) => {
  fake(ctx);
  ctx.mock.method(searchCap, "take", async () => true);
  let left = 46;
  ctx.mock.method(searchCap, "remaining", async () => left);
  for (let i = 0; i < 12; i++) assert.ok((await searchTracks(`quiet ${i}`, user(21))).ok);
  assert.deepEqual(await searchesLeft(user(21)), { left: 18, of: 30, everyone: false, signedIn: null });
  assert.equal(await leftToday("search", user(21)), 18);
  left = 45;
  assert.deepEqual(await searchTracks("quiet 12", user(21)), { ok: false, reason: "user_cap" }, "the day got busy");
  assert.deepEqual(await searchesLeft(user(21)), { left: 0, of: 10, everyone: false, signedIn: null });
  left = 46;
  for (let i = 12; i < 30; i++) assert.ok((await searchTracks(`quiet ${i}`, user(21))).ok);
  assert.deepEqual(await searchTracks("quiet 30", user(21)), { ok: false, reason: "user_cap" });
  for (let i = 0; i < 5; i++) assert.ok((await searchTracks(`quiet guest ${i}`, guest(21))).ok);
  assert.deepEqual(await searchTracks("quiet guest 5", guest(21)), { ok: false, reason: "user_cap" });
});

test("when YouTube says the day is used up, it isn't asked again, and nothing is saved", async (ctx) => {
  const seen = fake(ctx, { youtube: () => Response.json({ error: { errors: [{ reason: "quotaExceeded" }] } }, { status: 403 }) });
  const lock = ctx.mock.method(searchCap, "lock", async () => {});
  const save = ctx.mock.method(searchCache, "set", async () => {});
  assert.deepEqual(await searchTracks("over the limit", null), { ok: false, reason: "cap" });
  assert.equal(lock.mock.callCount(), 1);
  assert.equal(save.mock.callCount(), 0);
  ctx.mock.method(searchCap, "take", async () => false);
  assert.deepEqual(await searchTracks("over again", null), { ok: false, reason: "cap" });
  assert.equal(seen.youtube.length, 1);
});

test("the message says what is used up, when it comes back and what still works", () => {
  for (const text of [usedUp("cap", null), usedUp("user_cap", guest(1)), usedUp("user_cap", user(1))])
    assert.match(text, /used.*come back at midnight Pacific time\..*links and your library still work in the player\./);
  assert.match(usedUp("user_cap", guest(1)), /Sign in for more/);
  for (const text of [usedUp("cap", guest(1)), usedUp("user_cap", user(1))]) assert.doesNotMatch(text, /Sign in/);
});

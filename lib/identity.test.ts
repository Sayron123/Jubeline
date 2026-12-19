import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { verifyToken, whoIs } from "./identity.ts";
import { leftToday, personCap } from "./server.ts";

const realFetch = globalThis.fetch;
let authCalls = 0;

function fakeAuth(users: Record<string, { id: string; is_anonymous?: boolean }>) {
  authCalls = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    authCalls++;
    assert.match(String(url), /\/auth\/v1\/user$/);
    const token = String((init.headers as Record<string, string>).authorization).replace("Bearer ", "");
    const u = users[token];
    return u ? new Response(JSON.stringify(u), { status: 200 }) : new Response("{}", { status: 401 });
  }) as typeof fetch;
}

const TOKEN_A = "a".repeat(40);
const TOKEN_ANON = "b".repeat(40);
const TOKEN_BAD = "c".repeat(40);
const req = (headers: Record<string, string>) => new Request("http://x/api", { headers });

beforeEach(() => {
  globalThis.fetch = realFetch;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
});

test("per-person limits are off without Supabase", async () => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal(await whoIs(req({})), null);
});

test("a valid login token becomes a user key, anonymous and bad tokens become guests", async () => {
  fakeAuth({ [TOKEN_A]: { id: "user-1" }, [TOKEN_ANON]: { id: "guest-9", is_anonymous: true } });
  assert.deepEqual(await whoIs(req({ authorization: `Bearer ${TOKEN_A}` })), { key: "u:user-1", kind: "user" });
  const anon = await whoIs(req({ authorization: `Bearer ${TOKEN_ANON}`, "x-forwarded-for": "1.2.3.4" }));
  assert.equal(anon?.kind, "guest");
  const bad = await whoIs(req({ authorization: `Bearer ${TOKEN_BAD}`, "x-forwarded-for": "1.2.3.4" }));
  assert.deepEqual(bad, anon); // same address, same guest key
});

test("guests are keyed by a hash of the address, never the address itself", async () => {
  const a = await whoIs(req({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }));
  const b = await whoIs(req({ "x-forwarded-for": "203.0.113.8" }));
  assert.equal(a?.kind, "guest");
  assert.ok(!a?.key.includes("203.0.113.7"));
  assert.notEqual(a?.key, b?.key);
});

test("token checks are cached for a minute and a network failure means guest", async () => {
  fakeAuth({ ["d".repeat(40)]: { id: "user-2" } });
  assert.equal(await verifyToken("d".repeat(40)), "user-2");
  assert.equal(await verifyToken("d".repeat(40)), "user-2");
  assert.equal(authCalls, 1);
  globalThis.fetch = (async () => {
    throw new Error("down");
  }) as typeof fetch;
  assert.equal(await verifyToken("e".repeat(40)), null);
});

test("each person has their own daily allowance, users get more than guests", async () => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY; // memory counters
  const user1 = { key: "u:1", kind: "user" as const };
  const user2 = { key: "u:2", kind: "user" as const };
  const guest = { key: "g:1", kind: "guest" as const };
  for (let i = 0; i < 20; i++) assert.equal(await personCap("search", user1).take(), true);
  assert.equal(await personCap("search", user1).take(), false); // 21st search
  assert.equal(await personCap("search", user2).take(), true); // someone else is unaffected
  for (let i = 0; i < 5; i++) assert.equal(await personCap("search", guest).take(), true);
  assert.equal(await personCap("search", guest).take(), false);
  assert.equal(await leftToday("search", user1), 0);
  assert.ok((await leftToday("search", user2)) > 0);
  assert.equal(await personCap("puff", user1).take(), true); // separate budget per kind
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { searchTracks } from "./search.ts";
import { searchCap, searchCache, personCap } from "../../../shared/lib/server.ts";

const who = { kind: "guest", key: "g:sample" } as const;
test("personal searches skip both counters and caches and keep the key out of URLs", async (ctx) => {
  const take = ctx.mock.method(searchCap, "take", async () => false);
  const per = ctx.mock.method(personCap("search", who), "take", async () => false);
  const read = ctx.mock.method(searchCache, "get", async () => undefined);
  const save = ctx.mock.method(searchCache, "set", async () => {});
  const lock = ctx.mock.method(searchCap, "lock", async () => {});
  const calls: { url: string; key: string | null }[] = [];
  ctx.mock.method(globalThis, "fetch", async (url: URL, opts: RequestInit) => {
    calls.push({ url: url.href, key: new Headers(opts.headers).get("x-goog-api-key") });
    if (calls.length > 1) return Response.json({ error: { errors: [{ reason: "quotaExceeded" }] } }, { status: 403 });
    return Response.json({ items: [{ id: { videoId: "12345678901" }, snippet: { title: "Song" } }] });
  });
  const first = await searchTracks("song", who, "sample-private-key");
  assert.ok(first.ok && first.results.length === 1);
  assert.equal(calls[0].key, "sample-private-key");
  assert.equal(calls[0].url.includes("sample-private-key"), false);
  assert.deepEqual(await searchTracks("again", who, "other-private-key"), { ok: false, reason: "cap" });
  assert.equal(calls[1].key, "other-private-key");
  for (const spy of [take, per, read, save, lock]) assert.equal(spy.mock.callCount(), 0);
  assert.deepEqual(await searchTracks("shared", who), { ok: false, reason: "user_cap" });
  assert.equal(per.mock.callCount(), 1);
});

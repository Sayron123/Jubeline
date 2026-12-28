import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { searchCap } from "../../../shared/lib/server.ts";
import { resetBreaker } from "../../../shared/lib/store.ts";
import { GET as playlist } from "../playlist/route.ts";
import { GET as video } from "../video/route.ts";
import { GET as search } from "./route.ts";
import { GET as left } from "./left/route.ts";

const SHARED = "test-shared-key-0000";
const PERSONAL = "test-personal-key-0000";

/** YouTube and the shared store, both fake. `used` counts what each limit gave out. */
function fake(ctx: TestContext, full: string[] = []) {
  const before = { ...process.env };
  process.env.YOUTUBE_API_KEY = SHARED;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.SUPABASE_URL = "https://store.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
  resetBreaker();
  ctx.after(() => {
    process.env = before;
  });
  const seen = { keys: [] as (string | null)[], limits: [] as string[], everything: "" };
  ctx.mock.method(globalThis, "fetch", async (input: string | URL, opts: RequestInit = {}) => {
    const url = new URL(input);
    seen.everything += url.href + JSON.stringify([...new Headers(opts.headers)]) + String(opts.body);
    if (url.hostname === "www.googleapis.com") {
      seen.keys.push(new Headers(opts.headers).get("x-goog-api-key"));
      const snippet = { title: "Song", resourceId: { videoId: "12345678901" } };
      const id = url.pathname.endsWith("/search") ? { videoId: "12345678901" } : "12345678901";
      return Response.json({ items: [{ id, snippet }] });
    }
    if (!url.pathname.endsWith("/take_daily")) return Response.json(null);
    const kind = String(JSON.parse(String(opts.body)).p_name).split(":")[0];
    seen.limits.push(kind);
    return Response.json(full.includes(kind) ? -1 : 1);
  });
  return seen;
}

const get = (path: string, key?: string) =>
  new Request("https://jubeline.test" + path, {
    headers: { "x-forwarded-for": "10.2.0.1", ...(key !== undefined && { "x-youtube-key": key }) },
  });

test("a YouTube key from an old app is ignored: the search works, with our key and our limits", async (ctx) => {
  const seen = fake(ctx);
  // The second one used to be refused as a bad key.
  for (const [i, key] of [PERSONAL, "!"].entries()) {
    const res = await search(get(`/api/search?q=old app ${i}`, key));
    assert.equal(res.status, 200);
    assert.equal((await res.json()).results[0].id, "12345678901");
  }
  assert.deepEqual(seen.keys, [SHARED, SHARED]);
  assert.deepEqual(seen.limits, ["search", "youtube-search", "search", "youtube-search"]);
  assert.ok(!seen.everything.includes(PERSONAL), "the old key goes nowhere");
});

test("video and playlist links ignore the old key too, and take nothing from the searches", async (ctx) => {
  const seen = fake(ctx, ["search", "youtube-search"]);
  const one = await video(get("/api/video?v=12345678901", PERSONAL));
  const many = await playlist(get("/api/playlist?list=PL1234567890ab", PERSONAL));
  assert.deepEqual([one.status, many.status], [200, 200]);
  assert.deepEqual(seen.keys, [SHARED, SHARED]);
  assert.deepEqual(seen.limits, ["links", "youtube-links", "links", "youtube-links"]);
  assert.ok(!seen.everything.includes(PERSONAL));
});

test("a used-up day is a 429 with a clear message, and YouTube is not asked", async (ctx) => {
  for (const [full, error, text] of [
    ["youtube-search", "cap", /used up for everyone/],
    ["search", "user_cap", /You used your.*Sign in for more/],
  ] as const) {
    await ctx.test(error, async (sub) => {
      const seen = fake(sub, [full]);
      const res = await search(get(`/api/search?q=no more ${error}`));
      const body = await res.json();
      assert.equal(res.status, 429);
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.deepEqual([body.error, body.remaining], [error, 0]);
      assert.match(body.message, text);
      assert.deepEqual(seen.keys, []);
    });
  }
});

test("asking how many searches are left uses none, and tells a guest their own number", async (ctx) => {
  const seen = fake(ctx);
  ctx.mock.method(searchCap, "remaining", async () => 90);
  const res = await left(get("/api/search/left"));
  assert.equal(res.headers.get("cache-control"), "no-store");
  const body = await res.json();
  assert.deepEqual([body.of, body.signedIn], [5, 30]);
  assert.ok(body.left >= 0 && body.left <= 5);
  assert.deepEqual([seen.limits, seen.keys], [[], []]);
});

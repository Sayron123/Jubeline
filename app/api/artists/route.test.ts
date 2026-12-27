import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { GET } from "./route.ts";

const chan = (n: number) => "UC" + String(n).padStart(22, "c");
const vid = (n: number) => String(n).padStart(11, "v");

/** A pretend YouTube, without the shared store. `broken` paths answer with that status. */
function youtube(ctx: TestContext, has: number[], broken: Record<string, number> = {}, reason = "", store = "") {
  const env = { YOUTUBE_API_KEY: "test-placeholder", ARTIST_GUEST_DAILY_CAP: "7", NEXT_PUBLIC_SUPABASE_URL: store, SUPABASE_URL: store, SUPABASE_SERVICE_ROLE_KEY: store && "test-placeholder" };
  const prev = { ...process.env };
  Object.assign(process.env, env);
  ctx.after(() => {
    for (const name of Object.keys(env)) if (prev[name] === undefined) delete process.env[name]; else process.env[name] = prev[name];
  });
  const asked: string[] = [];
  ctx.mock.method(globalThis, "fetch", async (input: string | URL) => {
    const url = new URL(input);
    if (store && url.origin === store) throw new Error("The store is away, so limits are counted in memory");
    const path = url.pathname.split("/").at(-1)!;
    const of = url.searchParams.get("playlistId") ?? url.searchParams.get("id")!;
    asked.push(path);
    const status = broken[path] ?? broken[of];
    if (status) return Response.json({ error: { errors: [{ reason }] } }, { status });
    if (path === "channels") {
      const items = of.split(",").filter((id) => has.map(chan).includes(id));
      return Response.json({
        kind: "youtube#channelListResponse",
        ...(items.length && { items: items.map((id) => ({ id, snippet: { title: "Artist " + Number(id.replace(/\D/g, "")) }, contentDetails: { relatedPlaylists: { uploads: "UU" + id.slice(2) } } })) }),
      });
    }
    const n = path === "playlistItems" ? Number(of.replace(/\D/g, "")) : 0;
    if (path === "playlistItems") return Response.json({ items: [{ snippet: { title: "x", resourceId: { videoId: vid(n) } } }] });
    return Response.json({ items: of.split(",").map((id) => ({ id, snippet: { title: "Song", categoryId: "10", publishedAt: "2026-12-01T00:00:00Z" }, status: { embeddable: true } })) });
  });
  return asked;
}
let ip = 0;
const ask = (ids: string, from = ++ip) => GET(new Request(`https://jubeline.test/api/artists?ids=${ids}`, { headers: { "x-forwarded-for": `10.8.0.${from}` } }));

test("one request for all channels and two for each artist, and then nothing for six hours", async (ctx) => {
  const asked = youtube(ctx, [1, 2]);
  const res = await ask([chan(1), chan(2), chan(3), chan(1)].join(","));
  const { results } = await res.json();
  assert.deepEqual(asked.sort(), ["channels", "playlistItems", "playlistItems", "videos", "videos"]);
  assert.deepEqual(results.map((n: { artist: { name: string }; videos: unknown[] }) => [n.artist.name, n.videos.length]), [["Artist 1", 1], ["Artist 2", 1], ["", 0]]);
  assert.equal(results[0].videos[0].track.id, vid(1));
  assert.ok(Date.now() - results[0].videos[0].track.checked < 5000);
  assert.equal((await (await ask(chan(1))).json()).results.length, 1);
  assert.equal(asked.length, 5, "the second person's answer was saved");
});

test("an artist without uploads is no failure, and a failed one doesn't hide the others", async (ctx) => {
  youtube(ctx, [11, 12, 13], { ["UU" + chan(11).slice(2)]: 404, ["UU" + chan(12).slice(2)]: 500 });
  const body = await (await ask([11, 12, 13].map(chan).join(","))).json();
  assert.deepEqual(body.results.map((n: { artist: { name: string }; videos: unknown[] }) => [n.artist.name, n.videos.length]), [["Artist 11", 0], ["Artist 13", 1]]);
  assert.equal(body.message, undefined);
});

test("failures say what happened", async (ctx) => {
  youtube(ctx, [], { channels: 500 });
  assert.equal((await ask(chan(20))).status, 502);
});

test("YouTube's daily limit is named", async (ctx) => {
  youtube(ctx, [], { channels: 403 }, "quotaExceeded");
  const res = await ask(chan(21));
  assert.equal(res.status, 429);
  assert.match((await res.json()).message, /limit/);
});

test("one person can't use up everybody's units, and gets what was loaded before", async (ctx) => {
  const asked = youtube(ctx, [31, 32, 33, 34, 35], {}, "", "https://store.test");
  const body = await (await ask([31, 32, 33, 34, 35].map(chan).join(","), 200)).json();
  assert.equal(asked.length, 7);
  assert.ok(body.results.length >= 1 && body.results.length < 5);
  assert.match(body.message, /a lot of artists today.*midnight Pacific time/);
  assert.equal((await ask(chan(36), 200)).status, 429);
});

test("only channel ids are passed on, at most ten", async (ctx) => {
  const asked = youtube(ctx, []);
  const many = Array.from({ length: 11 }, (_, i) => chan(i)).join(",");
  for (const ids of ["", "nope", `${chan(1)},x&key=1`, vid(1), many]) assert.equal((await ask(ids)).status, 400);
  assert.equal(asked.length, 0);
});

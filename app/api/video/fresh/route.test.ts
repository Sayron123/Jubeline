import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { GET } from "./route.ts";

const A = "aaaaaaaaaaa";
const B = "bbbbbbbbbbb";

/** A pretend YouTube, without the shared store. */
function youtube(ctx: TestContext, reply: () => Response) {
  const env = { YOUTUBE_API_KEY: "test-placeholder", NEXT_PUBLIC_SUPABASE_URL: "", SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "" };
  const prev = { ...process.env };
  Object.assign(process.env, env);
  ctx.after(() => {
    for (const name of Object.keys(env)) if (prev[name] === undefined) delete process.env[name]; else process.env[name] = prev[name];
  });
  const asked: URL[] = [];
  ctx.mock.method(globalThis, "fetch", async (url: string | URL) => {
    asked.push(new URL(url));
    return reply();
  });
  return asked;
}
let ip = 0;
const ask = (ids: string) => GET(new Request(`https://jubeline.test/api/video/fresh?ids=${ids}`, { headers: { "x-forwarded-for": `10.9.0.${++ip}` } }));

test("many songs cost one request, and a video that is gone comes back without its details", async (ctx) => {
  const snippet = { title: "New name", channelTitle: "Artist - Topic", thumbnails: { medium: { url: "https://i.ytimg.com/a.jpg" } } };
  const asked = youtube(ctx, () => Response.json({ items: [{ id: A, snippet, status: { madeForKids: true } }] }));
  const res = await ask([A, B, A].join(","));
  const { results } = await res.json();
  assert.equal(asked.length, 1);
  assert.equal(asked[0].searchParams.get("id"), `${A},${B}`);
  assert.equal(asked[0].searchParams.get("part"), "snippet,status");
  assert.deepEqual([results[0].title, results[0].channel, results[0].kids], ["New name", "Artist - Topic", true]);
  assert.deepEqual([results[1].id, results[1].title, results[1].kids], [B, "Video not available", undefined]);
  assert.ok(results.every((t: { checked: number }) => Date.now() - t.checked < 5000));
});

test("a failed or strange answer never makes the app forget songs", async (ctx) => {
  let reply = () => Response.json({}, { status: 500 });
  youtube(ctx, () => reply());
  for (const next of [reply, () => Response.json({}), () => Response.json({ items: null })]) {
    reply = next;
    const res = await ask(A);
    assert.equal(res.status, 502);
    assert.equal((await res.json()).results, undefined);
  }
});

test("only video ids are passed on, at most 50", async (ctx) => {
  const asked = youtube(ctx, () => Response.json({ items: [] }));
  const many = Array.from({ length: 51 }, (_, i) => String(i).padStart(11, "v")).join(",");
  for (const ids of ["", "nope", `${A},x&key=1`, many]) assert.equal((await ask(ids)).status, 400);
  assert.equal(asked.length, 0);
});

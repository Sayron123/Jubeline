import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { GET } from "./route.ts";

/** A pretend YouTube, without the shared store. Countries in `broken` answer with that status. */
function youtube(ctx: TestContext, broken: Record<string, number> = {}, reason = "", key = "test-placeholder") {
  const env = { YOUTUBE_API_KEY: key, NEXT_PUBLIC_SUPABASE_URL: "", SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "" };
  const prev = { ...process.env };
  Object.assign(process.env, env);
  ctx.after(() => {
    for (const name of Object.keys(env)) if (prev[name] === undefined) delete process.env[name]; else process.env[name] = prev[name];
  });
  const asked: string[] = [];
  ctx.mock.method(globalThis, "fetch", async (input: string | URL) => {
    const q = new URL(input).searchParams;
    const country = q.get("regionCode")!;
    assert.deepEqual([q.get("chart"), q.get("videoCategoryId")], ["mostPopular", "10"]);
    asked.push(country);
    if (broken[country]) return Response.json({ error: { errors: [{ reason }] } }, { status: broken[country] });
    return Response.json({ items: [{ id: `song-in-${country}-`, snippet: { title: country }, status: { embeddable: true } }] });
  });
  return asked;
}
const ask = (country?: string) => GET(new Request("https://jubeline.test/api/popular", { headers: country ? { "x-vercel-ip-country": country } : {} }));
const titles = async (res: Response) => (await res.json()).results.map((t: { title: string }) => t.title);

test("each country is asked for once, and its list is shared", async (ctx) => {
  const asked = youtube(ctx);
  assert.deepEqual(await titles(await ask("PH")), ["PH"]);
  assert.deepEqual(await titles(await ask("PH")), ["PH"]);
  assert.deepEqual(await titles(await ask("JP")), ["JP"]);
  assert.deepEqual(asked, ["PH", "JP"]);
});

test("a country without a list gets another one, and is not tried again", async (ctx) => {
  const asked = youtube(ctx, { XX: 400, AQ: 404 });
  assert.deepEqual(await titles(await ask("XX")), ["US"]);
  assert.deepEqual(await titles(await ask("AQ")), ["US"]);
  await ask("XX");
  assert.deepEqual(asked, ["XX", "US", "AQ", "US"]);
});

test("failures say what happened and are not kept", async (ctx) => {
  const broken: Record<string, number> = { DE: 500, US: 400 };
  youtube(ctx, broken);
  assert.equal((await ask("DE")).status, 502);
  assert.equal((await ask()).status, 502, "the United States itself is tried once");
  delete broken.DE;
  assert.deepEqual(await titles(await ask("DE")), ["DE"]);
});

test("YouTube's daily limit is named", async (ctx) => {
  youtube(ctx, { FR: 403 }, "quotaExceeded");
  assert.equal((await ask("FR")).status, 429);
});

test("without a key there is no list", async (ctx) => {
  youtube(ctx, {}, "", "");
  assert.equal((await ask("IT")).status, 503);
});

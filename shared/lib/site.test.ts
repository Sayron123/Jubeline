import test from "node:test";
import assert from "node:assert/strict";

/** Loads site.ts as the given build would see it. */
async function load(site: string | undefined, page: string) {
  if (site === undefined) delete process.env.APP_SITE;
  else process.env.APP_SITE = site;
  Object.assign(globalThis, { window: { location: { origin: page } } });
  return (await import(`./site.ts?${encodeURIComponent(site + page)}`)) as typeof import("./site.ts");
}

test("the website uses its own origin and only counts HTTPS as encrypted", async () => {
  const web = await load(undefined, "https://jubeline.example");
  assert.equal(web.inApp, false);
  assert.equal(web.siteUrl("/remote"), "https://jubeline.example/remote");
  assert.equal(web.encrypted(), true);
  assert.equal((await load(undefined, "http://192.168.1.5:3000")).encrypted(), false);
});

test("the apps call the hosted site, so personal keys work from a custom scheme", async (ctx) => {
  const app = await load("https://jubeline.example", "tauri://localhost");
  assert.equal(app.inApp, true);
  assert.equal(app.siteUrl("/remote"), "https://jubeline.example/remote");
  assert.equal(app.encrypted(), true);
  assert.equal((await load("http://localhost:3000", "https://tauri.localhost")).encrypted(), false);

  const calls = ctx.mock.method(globalThis, "fetch", async () => new Response());
  await app.api("/api/search?q=x", { method: "POST" });
  assert.deepEqual(calls.mock.calls[0].arguments, [
    "https://jubeline.example/api/search?q=x",
    { method: "POST", redirect: "error" },
  ]);
});

import test from "node:test";
import assert from "node:assert/strict";
import cfg from "../../next.config.ts";

/** The headers that next.config.ts puts on a path. */
async function on(path: string) {
  const found = (await cfg.headers!()).filter(({ source }) => new RegExp(`^${source}$`).test(path));
  return Object.fromEntries(found.flatMap(({ headers }) => headers.map((h) => [h.key, h.value])));
}

test("other websites can't show Jubeline's pages inside their own", async () => {
  for (const path of ["/", "/player", "/login", "/remote", "/docs/player", "/embed.html/x", "/embedXhtml"]) {
    const h = await on(path);
    assert.match(h["Content-Security-Policy"], /frame-ancestors 'none'/, path);
    assert.equal(h["X-Frame-Options"], "DENY");
    assert.equal(h["X-Content-Type-Options"], "nosniff");
  }
});

test("the macOS and iOS apps can still show the video through embed.html", async () => {
  const h = await on("/embed.html");
  assert.equal(h["X-Frame-Options"], undefined);
  assert.equal(h["Content-Security-Policy"], undefined);
  assert.equal(h["X-Content-Type-Options"], "nosniff");
});

test("YouTube is told which site shows its player", async () => {
  for (const path of ["/player", "/embed.html"]) assert.equal((await on(path))["Referrer-Policy"], "strict-origin-when-cross-origin");
});

test("the return page of a sign-in keeps its own rules", async () => {
  assert.deepEqual(await on("/auth/return/0123"), {});
});

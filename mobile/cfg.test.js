const test = require("node:test");
const assert = require("node:assert/strict");
const cfg = require("./capacitor.config.js");

test("the app ships the bundled UI and never loads a website", () => {
  assert.equal(cfg.webDir, "../spa/dist");
  assert.equal(cfg.server, undefined);
  assert.equal(cfg.android.allowMixedContent, false);
});

test("the app origins are the ones the API allows", async () => {
  const { APP_ORIGINS } = await import("../shared/lib/cors.ts");
  // Capacitor's defaults, used because the config has no server block.
  assert.ok(APP_ORIGINS.includes("https://localhost"));
  assert.ok(APP_ORIGINS.includes("capacitor://localhost"));
});

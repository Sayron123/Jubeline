const test = require("node:test");
const assert = require("node:assert/strict");
const { statSync } = require("node:fs");
const { join } = require("node:path");

function load(raw) {
  const prev = process.env.APP_URL;
  try {
    if (raw === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = raw;
    delete require.cache[require.resolve("./capacitor.config.js")];
    return require("./capacitor.config.js");
  } finally {
    if (prev === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = prev;
  }
}

test("Capacitor starts at /player on the configured HTTPS origin", () => {
  const cfg = load("https://music.example:8080/");
  assert.equal(cfg.server.url, "https://music.example:8080");
  assert.equal(cfg.server.appStartPath, "/player");
  assert.equal(cfg.server.cleartext, false);
  assert.equal(cfg.android.allowMixedContent, false);
  assert.equal(statSync(join(__dirname, cfg.webDir, cfg.server.appStartPath)).size, 0);
});

test("mobile builds reject missing, insecure or credential-bearing URLs and path overrides", () => {
  for (const raw of [
    undefined,
    "http://example.org",
    "file:///tmp/app",
    "https://name@example.org",
    "https://example.org/other",
    "https://example.org/?q=1",
    "https://example.org/#frag"
  ]) assert.throws(() => load(raw), /APP_URL/);
});

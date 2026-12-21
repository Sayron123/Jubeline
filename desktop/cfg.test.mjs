import assert from "node:assert/strict";
import test from "node:test";
import { cfg } from "./cfg.mjs";

test("the configured HTTPS origin owns the player and the only native capability", () => {
  const { app, version } = cfg("https://player.example:8443/", "1.2.3");
  assert.equal(version, "1.2.3");
  assert.equal(app.windows[0].url, "https://player.example:8443/player");
  assert.equal(app.windows[0].decorations, false);
  const [acl] = app.security.capabilities;
  assert.deepEqual(acl.remote.urls, ["https://player.example:8443/*"]);
  assert.deepEqual(acl.permissions, ["player-controls"]);
  assert.equal(acl.local, false);
});

test("reject insecure URLs, wildcard hosts, credentials, paths and queries", () => {
  for (const raw of [
    "",
    "http://example.org",
    "https://*.example.org",
    "https://me@example.org",
    "https://example.org/play",
    "https://example.org/?foo",
  ]) {
    assert.throws(() => cfg(raw));
  }
});

test("a trailing newline from a pasted variable is ignored", () => {
  assert.equal(cfg("https://player.example\n", "1.0.0").app.windows[0].url, "https://player.example/player");
});

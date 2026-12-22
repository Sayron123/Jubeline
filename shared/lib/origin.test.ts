import test from "node:test";
import assert from "node:assert/strict";
import { siteOrigin } from "./origin.ts";

test("one HTTPS origin is accepted, with pasted whitespace or a trailing slash", () => {
  assert.equal(siteOrigin("https://player.example:8443/"), "https://player.example:8443");
  assert.equal(siteOrigin("https://player.example\n"), "https://player.example");
});

test("reject missing or insecure URLs, wildcard hosts, credentials, paths, queries and fragments", () => {
  for (const raw of [
    undefined,
    "",
    "http://example.org",
    "file:///tmp/app",
    "https://*.example.org",
    "https://me@example.org",
    "https://example.org/play",
    "https://example.org/?foo",
    "https://example.org/#frag",
  ])
    assert.throws(() => siteOrigin(raw), /APP_URL/);
});

test("a local server is for development builds only", () => {
  assert.throws(() => siteOrigin("http://localhost:3000"));
  assert.equal(siteOrigin("http://localhost:3000", true), "http://localhost:3000");
  assert.throws(() => siteOrigin("http://192.168.1.5:3000", true));
});

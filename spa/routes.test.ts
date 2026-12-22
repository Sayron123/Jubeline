import test from "node:test";
import assert from "node:assert/strict";
import { screenFor } from "./routes.ts";

test("the logo and the first launch both open the player", () => {
  assert.equal(screenFor("/"), "/player");
  assert.equal(screenFor("/index.html"), "/player");
});

test("app screens stay in the app and every other page does not", () => {
  for (const path of ["/player", "/login", "/settings", "/remote"]) assert.equal(screenFor(path), path);
  assert.equal(screenFor("/login/?code=1#x"), "/login");
  for (const path of ["/docs", "/docs/keys", "/privacy", "/terms", "/download", "https://example.org/player"])
    assert.equal(screenFor(path), null);
});

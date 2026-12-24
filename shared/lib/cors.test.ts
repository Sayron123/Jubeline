import test from "node:test";
import assert from "node:assert/strict";
import { APP_ORIGINS, cors } from "./cors.ts";

test("each app origin is echoed back, never a wildcard", () => {
  for (const origin of APP_ORIGINS) assert.equal(cors(origin)["Access-Control-Allow-Origin"], origin);
  assert.ok(!APP_ORIGINS.includes("*"));
});

test("other origins get no access", () => {
  for (const origin of [null, "null", "https://evil.example", "https://tauri.localhost.evil.example", "http://localhost"])
    assert.deepEqual(cors(origin), { Vary: "Origin" });
});

test("apps up to 0.6.0 pass the browser's check, which refuses a request with a header that isn't listed", () => {
  const allowed = cors("https://tauri.localhost")["Access-Control-Allow-Headers"].split(", ");
  for (const sent of ["authorization", "content-type", "x-youtube-key", "x-gemini-key"]) assert.ok(allowed.includes(sent), sent);
});

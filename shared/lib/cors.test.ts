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

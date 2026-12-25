import test from "node:test";
import assert from "node:assert/strict";
import { APP_ORIGINS, cors, fromUs } from "./cors.ts";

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

const asks = (headers: Record<string, string>) => fromUs(new Headers({ host: "jubeline.test", ...headers }));

test("our own pages, the apps and requests without a browser pass", () => {
  assert.ok(asks({ "sec-fetch-site": "same-origin" }));
  assert.ok(asks({ "sec-fetch-site": "none" }));
  for (const origin of APP_ORIGINS) assert.ok(asks({ origin, "sec-fetch-site": "cross-site" }), origin);
  assert.ok(asks({}));
});

test("a server behind another one, or at home without https, still knows its own pages", () => {
  assert.ok(asks({ origin: "https://music.example", host: "10.0.0.2:3000", "sec-fetch-site": "same-origin" }));
  assert.ok(asks({ origin: "http://192.168.1.5:3000", host: "192.168.1.5:3000" }));
  assert.ok(asks({ origin: "https://music.example", host: "10.0.0.2:3000", "x-forwarded-host": "music.example" }));
});

test("pages of other websites are kept out, also when they send no origin", () => {
  assert.ok(!asks({ "sec-fetch-site": "cross-site" }));
  assert.ok(!asks({ "sec-fetch-site": "same-site" }));
  assert.ok(!asks({ origin: "https://other.example", "sec-fetch-site": "cross-site" }));
  for (const origin of ["https://other.example", "null", "https://jubeline.test.other.example", "https://localhost.other.example"])
    assert.ok(!asks({ origin }), origin);
});

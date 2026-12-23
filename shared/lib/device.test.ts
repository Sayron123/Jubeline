import test from "node:test";
import assert from "node:assert/strict";
import { deviceOf } from "./device.ts";

const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const PIXEL = "Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const TABLET = "Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";

test("names PCs by app or browser", () => {
  assert.deepEqual(deviceOf(WIN + " Edg/143.0.0.0", "desktop"), { phone: false, name: "Windows app" });
  assert.deepEqual(deviceOf(WIN, null), { phone: false, name: "Chrome on Windows" });
  assert.deepEqual(deviceOf(WIN + " Edg/143.0.0.0", null), { phone: false, name: "Edge on Windows" });
  assert.deepEqual(deviceOf(MAC, null), { phone: false, name: "Safari on Mac" });
  assert.deepEqual(deviceOf("", null), { phone: false, name: "Browser" });
});

test("the phone app and phone browsers are phones", () => {
  assert.equal(deviceOf(TABLET, "mobile").phone, true);
  assert.equal(deviceOf(PIXEL, null).phone, true);
  assert.equal(deviceOf(IPHONE, null).phone, true);
  assert.equal(deviceOf(TABLET, null).phone, false, "an Android tablet's browser can still be the player");
});

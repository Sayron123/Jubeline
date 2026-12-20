import test from "node:test";
import assert from "node:assert/strict";
import { detect, dl, latest } from "./dl.ts";

test("install choices distinguish iPad desktop mode and Mac", () => {
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X)";
  assert.equal(detect(mac, 5), "ios");
  assert.equal(detect(mac, 0), "macos");
  assert.equal(detect("iPhone; CPU iPhone OS 18 like Mac OS X", 5), "ios");
  assert.equal(detect("Linux; Android", 4), "android");
  assert.equal(detect("Windows NT 10.0", 10), "windows");
  assert.equal(detect("Linux x86_64", 0), null);
});

test("all five installers use stable asset names on latest", () => {
  assert.deepEqual(
    Object.values(dl),
    ["jubeline.exe", "jubeline.msi", "jubeline-arm64.dmg", "jubeline-x64.dmg", "jubeline.apk"].map(
      (file) => latest + "/download/" + file,
    ),
  );
});

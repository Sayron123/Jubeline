const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const cfg = require("./capacitor.config.js");

test("the app ships the bundled UI and never loads a website", () => {
  assert.equal(cfg.webDir, "../spa/dist");
  assert.equal(cfg.server, undefined);
  assert.equal(cfg.android.allowMixedContent, false);
});

test("Android updates come from the release's fixed addresses", async () => {
  const { dl, latest } = await import("../shared/lib/dl.ts");
  const java = readFileSync(__dirname + "/android/app/src/main/java/com/sayron123/jubeline/AppUpdatePlugin.java", "utf8");
  const [, base] = java.match(/RELEASE = "([^"]+)"/);
  const [, apk] = java.match(/APK = RELEASE \+ "([^"]+)"/);
  assert.equal(base, latest + "/download/");
  assert.equal(base + apk, dl.apk);
});

test("the scanner reads codes with the library that is in the app", () => {
  const camera = readFileSync(__dirname + "/../features/remote/camera.ts", "utf8");
  const gradle = readFileSync(__dirname + "/android/app/build.gradle", "utf8");
  // build.gradle leaves out ML Kit's native part, so asking for ML Kit would crash.
  assert.match(gradle, /excludes \+= "\*\*\/libbarhopper_v3\.so"/);
  assert.match(camera, /scanningLibrary: "zxing"/);
  assert.match(readFileSync(__dirname + "/ios/App/App/Info.plist", "utf8"), /<key>NSCameraUsageDescription<\/key>/);
});

test("the app origins are the ones the API allows", async () => {
  const { APP_ORIGINS } = await import("../shared/lib/cors.ts");
  // Capacitor's defaults, used because the config has no server block.
  assert.ok(APP_ORIGINS.includes("https://localhost"));
  assert.ok(APP_ORIGINS.includes("capacitor://localhost"));
});

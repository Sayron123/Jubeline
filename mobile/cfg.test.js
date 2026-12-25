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

test("sign-in comes back to this app only, and only from the address that Supabase uses", async () => {
  const { RETURN } = await import("../features/auth/callback.ts");
  const root = __dirname + "/../";
  const read = (path) => readFileSync(root + path, "utf8");
  const manifest = read("mobile/android/app/src/main/AndroidManifest.xml");
  const plugin = read("mobile/android/app/src/main/java/com/sayron123/jubeline/SignInPlugin.java");
  const main = read("mobile/android/app/src/main/java/com/sayron123/jubeline/MainActivity.java");

  const [links, ...more] = manifest.match(/<intent-filter[^>]*>(?:(?!<\/intent-filter>)[\s\S])*<data[\s\S]*?<\/intent-filter>/g);
  assert.deepEqual(more, []);
  assert.match(links, /android:autoVerify="true"/);
  assert.ok(links.includes(`<data android:scheme="https" android:host="\${site}" android:pathPrefix="${RETURN}/" />`));
  assert.ok(plugin.includes(`RETURN = "${RETURN}/"`));
  assert.match(plugin, /@CapacitorPlugin\(name = "PhoneSignIn"\)/);
  assert.match(read("features/auth/native.ts"), /phonePlugin\("PhoneSignIn"\)/);
  assert.match(main, /registerPlugin\(SignInPlugin\.class\)/);

  // The repository variable can end in a line break, which is not allowed in an address.
  assert.match(read("mobile/android/app/build.gradle"), /site: new URI\(\(System\.getenv\("APP_URL"\) \?: "[^"]+"\)\.trim\(\)\)\.host/);

  const [site, ...others] = JSON.parse(read("public/.well-known/assetlinks.json"));
  assert.deepEqual(others, []);
  // Only opening links. The site must not also share its saved passwords with the app.
  assert.deepEqual(site.relation, ["delegate_permission/common.handle_all_urls"]);
  assert.equal(site.target.package_name, cfg.appId);
  assert.equal(site.target.sha256_cert_fingerprints.length, 1);
  assert.match(site.target.sha256_cert_fingerprints[0], /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});

test("the shortcuts under Android's icon open the places the page knows, without ending the song", async () => {
  const { PLACES } = await import("../features/player/lib/jump.ts");
  const main = __dirname + "/android/app/src/main/";
  const read = (path) => readFileSync(main + path, "utf8");
  const all = (text, find) => [...text.matchAll(find)].map((m) => m[1]);
  const xml = read("res/xml/shortcuts.xml");
  const plugin = read("java/com/sayron123/jubeline/JumpPlugin.java");
  const manifest = read("AndroidManifest.xml");
  const activity = (name) => manifest.match(new RegExp(`<activity\\b[^>]*android:name="\\.${name}"[^>]*>`))[0];

  assert.deepEqual(all(xml, /shortcutId="([^"]+)"/g), [...PLACES]);
  assert.deepEqual(all(xml, /<extra android:name="com\.sayron123\.jubeline\.OPEN" android:value="([^"]+)"/g), [...PLACES]);
  assert.match(plugin, /OPEN = "com\.sayron123\.jubeline\.OPEN"/);
  assert.deepEqual(all(plugin.match(/PLACES = Arrays\.asList\((.+)\)/)[1], /"([^"]+)"/g), [...PLACES]);

  // Android clears the task of what a shortcut opens. MainActivity's would take the song with it.
  assert.deepEqual(new Set(all(xml, /targetClass="([^"]+)"/g)), new Set([cfg.appId + ".JumpActivity"]));
  assert.deepEqual(new Set(all(xml, /targetPackage="([^"]+)"/g)), new Set([cfg.appId]));
  assert.match(activity("JumpActivity"), /android:taskAffinity=""/);
  assert.match(activity("JumpActivity"), /android:exported="false"/);
  assert.match(activity("MainActivity"), /android:launchMode="singleTask"/);
});

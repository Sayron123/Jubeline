import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const conf = JSON.parse(readFileSync(new URL("./src-tauri/tauri.conf.json", import.meta.url), "utf8"));

test("the window opens the bundled UI, never a website", () => {
  assert.equal(conf.build.frontendDist, "../../spa/dist");
  assert.equal(conf.build.devUrl, undefined);
  const [win, ...more] = conf.app.windows;
  assert.equal(more.length, 0);
  assert.equal(win.url, "index.html");
  assert.equal(win.decorations, false);
});

test("native commands are granted to bundled content only", () => {
  const [acl, mini, ...more] = conf.app.security.capabilities;
  assert.equal(more.length, 0);
  for (const cap of [acl, mini]) {
    assert.equal(cap.local, true);
    assert.equal(cap.remote, undefined);
  }
  assert.deepEqual(acl.windows, ["main"]);
  assert.deepEqual(acl.permissions, ["player-controls"]);
  assert.deepEqual(mini.windows, ["mini"]);
  assert.deepEqual(mini.permissions, ["mini-controls"]);
});

test("the mini player window gets only the commands it needs", () => {
  const toml = readFileSync(new URL("./src-tauri/permissions/player.toml", import.meta.url), "utf8");
  const block = toml.slice(toml.indexOf('identifier = "mini-controls"'));
  const allowed = JSON.parse(block.match(/commands\.allow = (\[[^\]]*\])/)[1]);
  assert.deepEqual(allowed.sort(), ["close", "drag", "resize_top", "shape", "show_main"]);
});

test("the mini player window has the main window's origin and guards", () => {
  const src = readFileSync(new URL("./src-tauri/src/mini.rs", import.meta.url), "utf8");
  assert.match(src, /site::guard\(WebviewWindowBuilder::new\(&app, LABEL, WebviewUrl::App\("mini\.html"/);
  assert.match(src, /\.use_https_scheme\(true\)/);
});

test("the Windows origin stays the one the API allows and local data is stored under", () => {
  assert.equal(conf.app.windows[0].useHttpsScheme, true);
});

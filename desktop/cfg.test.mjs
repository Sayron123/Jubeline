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
  const [acl, ...more] = conf.app.security.capabilities;
  assert.equal(more.length, 0);
  assert.equal(acl.local, true);
  assert.equal(acl.remote, undefined);
  assert.deepEqual(acl.windows, ["main"]);
  assert.deepEqual(acl.permissions, ["player-controls"]);
});

test("the Windows origin stays the one the API allows and local data is stored under", () => {
  assert.equal(conf.app.windows[0].useHttpsScheme, true);
});

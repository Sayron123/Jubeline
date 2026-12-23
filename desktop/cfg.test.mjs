import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { latest } from "../shared/lib/dl.ts";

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

test("the player window gets exactly these commands", () => {
  const toml = readFileSync(new URL("./src-tauri/permissions/player.toml", import.meta.url), "utf8");
  const allowed = JSON.parse(toml.match(/commands\.allow = (\[[^\]]*\])/)[1].replace(/,\s*\]/, "]"));
  assert.deepEqual(allowed.sort(), [
    "app_version", "check_update", "choose_folder", "close", "drag", "folder", "install_update", "minimize",
    "old_data", "pin", "read_key", "resize_top", "shape", "shrink", "take_link", "taskbar", "toggle_maximize",
    "window_state", "write_key",
  ]);
});

test("updates come from one fixed HTTPS address and are never accepted unsigned", () => {
  const { pubkey, ...rest } = conf.plugins.updater;
  assert.equal(typeof pubkey, "string");
  // Exactly these: no "dangerous..." option and no downgrades.
  assert.deepEqual(rest, { endpoints: [latest + "/download/latest.json"], requireSignedVersion: true });
});

test("the Windows origin stays the one the API allows and local data is stored under", () => {
  assert.equal(conf.app.windows[0].useHttpsScheme, true);
});

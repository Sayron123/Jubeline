import test from "node:test";
import assert from "node:assert/strict";
import { where } from "./links.ts";

const site = "https://jubeline.example";

test("guides, privacy and terms stay in the pop-up", () => {
  assert.deepEqual(where("/docs", site), { to: "docs", guide: "/docs" });
  assert.deepEqual(where("/docs/install/docker/", site), { to: "docs", guide: "/docs/install/docker" });
  assert.deepEqual(where("/privacy#delete", site), { to: "privacy", hash: "delete" });
  assert.deepEqual(where(site + "/terms", site), { to: "terms", hash: "" });
});

test("player and settings links close the pop-up", () => {
  assert.deepEqual(where("/player", site), { to: "player" });
  assert.deepEqual(where("/settings", site), { to: "settings" });
});

test("sign-in and phone remote links show the Account tab", () => {
  assert.deepEqual(where("/login", site), { to: "account" });
  assert.deepEqual(where("/remote", site), { to: "account" });
});

test("other pages and outside sites open in a new tab", () => {
  assert.deepEqual(where("/download#android", site), { to: "out", url: site + "/download#android" });
  assert.deepEqual(where("https://aistudio.google.com/apikey", site), { to: "out", url: "https://aistudio.google.com/apikey" });
});

test("mailto and script links are left to the browser", () => {
  assert.equal(where("mailto:a@b.c", site), null);
  assert.equal(where("javascript:alert(1)", site), null);
});

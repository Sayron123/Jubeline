import test from "node:test";
import assert from "node:assert/strict";
import { offered } from "./tabs.ts";

const all = ["General", "AI", "Shortcuts", "Devices"].map((name) => ({ name }));
const names = (phone: boolean) => offered(all, "General", phone).tabs.map(({ name }) => name);

test("a phone has no Shortcuts, a computer does", () => {
  assert.deepEqual(names(true), ["General", "AI", "Devices"]);
  assert.deepEqual(names(false), ["General", "AI", "Shortcuts", "Devices"]);
});

test("the chosen section stays valid when the layout changes", () => {
  // Devices moves up one place on a phone, so a remembered place would show another section.
  for (const phone of [false, true]) assert.equal(offered(all, "Devices", phone).shown.name, "Devices");
  assert.equal(offered(all, "Shortcuts", false).shown.name, "Shortcuts");
  assert.equal(offered(all, "Shortcuts", true).shown.name, "General");
});

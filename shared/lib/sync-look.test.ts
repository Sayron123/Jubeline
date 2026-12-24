import test from "node:test";
import assert from "node:assert/strict";
import { follow, holds, land, type Look, type Shown } from "./sync-look.ts";

const open = (look: Look, text: string): Shown => ({ look, text, fresh: false });

test("an already synced screen opens with a still check", () => {
  const shown = open("done", "Synced");
  assert.equal(follow(shown, "done", "Synced"), shown);
  assert.equal(shown.fresh, false);
});

test("finishing waits, and only then draws the check", () => {
  const busy = open("busy", "Syncing…");
  assert.equal(holds(busy, "done"), true);
  assert.equal(follow(busy, "done", "Synced"), busy);
  assert.deepEqual(land("Synced"), { look: "done", text: "Synced", fresh: true });
});

test("quick changes while waiting keep the ring turning", () => {
  let shown = open("busy", "Syncing…");
  for (let i = 0; i < 10; i++) {
    const next = follow(follow(shown, "done", "Synced"), "busy", "Syncing…");
    assert.equal(next, shown);
    shown = next;
  }
});

test("syncing again and problems show at once, without a celebration", () => {
  assert.deepEqual(follow(land("Synced"), "busy", "Syncing…"), open("busy", "Syncing…"));
  assert.deepEqual(follow(open("busy", "Syncing…"), "trouble", "Sync unavailable"), open("trouble", "Sync unavailable"));
});

test("synced without syncing first stays still", () => {
  for (const look of ["device", "trouble", "none"] as const) {
    assert.equal(holds(open(look, ""), "done"), false);
    assert.equal(follow(open(look, ""), "done", "Synced").fresh, false);
  }
});

test("new words for the same kind of state replace the old ones", () => {
  const shown = follow(open("trouble", "Sync unavailable"), "trouble", "Local storage blocked");
  assert.equal(shown.text, "Local storage blocked");
});

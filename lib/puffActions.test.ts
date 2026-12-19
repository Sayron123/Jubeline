import { test } from "node:test";
import assert from "node:assert/strict";
import { addToQueue, applyVolume, clampVolume, insertNext } from "./puffActions.ts";

const t = (id: string) => ({ id, title: id, channel: "c", thumb: "" });

test("insertNext goes after the current track", () => {
  const r = insertNext([t("a"), t("b")], 0, t("x"));
  assert.deepEqual(r.queue.map((x) => x.id), ["a", "x", "b"]);
  assert.equal(r.index, 1);
  assert.equal(insertNext([], -1, t("x")).index, 0);
});

test("addToQueue next and end", () => {
  const q = [t("a"), t("b")];
  assert.deepEqual(addToQueue(q, 0, t("x"), "next").map((x) => x.id), ["a", "x", "b"]);
  assert.deepEqual(addToQueue(q, 0, t("x"), "end").map((x) => x.id), ["a", "b", "x"]);
});

test("volume stays between 0 and 100", () => {
  assert.equal(clampVolume(140), 100);
  assert.equal(applyVolume(90, { delta: 15 }), 100);
  assert.equal(applyVolume(10, { delta: -15 }), 0);
  assert.equal(applyVolume(10, { set: 55.4 }), 55);
  assert.equal(applyVolume(10, {}), 10);
});

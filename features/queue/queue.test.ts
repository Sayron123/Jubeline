import { test } from "node:test";
import assert from "node:assert/strict";
import { nextIndex, prevIndex, removeAt, move, skipIndex, soonIndex } from "./queue.ts";

const base = { length: 3, index: 0, shuffle: false, repeat: "off" as const };

test("next walks the queue and stops at the end", () => {
  assert.equal(nextIndex(base), 1);
  assert.equal(nextIndex({ ...base, index: 2 }), null);
});

test("repeat all wraps, repeat one stays", () => {
  assert.equal(nextIndex({ ...base, index: 2, repeat: "all" }), 0);
  assert.equal(nextIndex({ ...base, index: 1, repeat: "one" }), 1);
});

test("a song that can't be played is left behind, also with repeat one", () => {
  const failed = (i: number) => i === 1;
  for (const repeat of ["off", "one", "all"] as const) assert.equal(skipIndex({ ...base, index: 1, repeat, failed }), 2);
  assert.equal(skipIndex({ ...base, index: 0, failed: (i) => i < 2 }), 2);
  assert.equal(skipIndex({ ...base, index: 2, failed: (i) => i === 2 }), null);
  for (const r of [0, 0.34, 0.67, 0.99])
    assert.equal(skipIndex({ ...base, index: 0, shuffle: true, rand: () => r, failed: (i) => i !== 2 }), 2);
});

test("skipping stops when every song failed", () => {
  const failed = () => true;
  for (const repeat of ["off", "one", "all"] as const)
    for (const shuffle of [false, true])
      for (const length of [1, 3]) assert.equal(skipIndex({ length, index: 0, shuffle, repeat, failed }), null);
});

test("shuffle never picks the current track", () => {
  for (const r of [0, 0.34, 0.67, 0.99]) {
    const n = nextIndex({ ...base, index: 1, shuffle: true, rand: () => r });
    assert.notEqual(n, 1);
    assert.ok(n! >= 0 && n! < 3);
  }
});

test("prev uses history, else steps back", () => {
  assert.deepEqual(prevIndex([2, 0], 3, 1), { index: 0, history: [2] });
  assert.deepEqual(prevIndex([], 3, 2), { index: 1, history: [] });
});

test("removeAt keeps the current track pointing at the same song", () => {
  assert.deepEqual(removeAt(["a", "b", "c"], 0, 1), { list: ["b", "c"], current: 0 });
  assert.deepEqual(removeAt(["a", "b", "c"], 2, 1), { list: ["a", "b"], current: 1 });
});

test("move keeps the current track pointing at the same song", () => {
  assert.deepEqual(move(["a", "b", "c"], 0, 2, 1), { list: ["b", "c", "a"], current: 0 });
  assert.deepEqual(move(["a", "b", "c"], 1, 0, 1), { list: ["b", "a", "c"], current: 0 });
});

test("a start-next song is found after moves and forgotten once removed", () => {
  const [a, b, c] = [{ id: "a" }, { id: "b" }, { id: "b" }];
  assert.equal(soonIndex([c], [a, b, c]), 2); // the added copy, not the same song elsewhere
  assert.equal(soonIndex([c], [c, a, b]), 0);
  assert.equal(soonIndex([c, a], [b, a]), 1);
  assert.equal(soonIndex([c], [a, b]), null);
});

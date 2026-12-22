import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addedNotice,
  addMany,
  addToQueue,
  applyVolume,
  clampVolume,
  dedupeSaved,
  followInsert,
  followMove,
  insertNext,
  placeNext,
  unique,
} from "./actions.ts";

const t = (id: string) => ({ id, title: id, channel: "c", thumb: "" });
const ids = (q: { id: string }[]) => q.map((x) => x.id);

test("insertNext goes after the current track", () => {
  const r = insertNext([t("a"), t("b")], 0, t("x"));
  assert.deepEqual(ids(r.queue), ["a", "x", "b"]);
  assert.equal(r.index, 1);
  assert.equal(insertNext([], -1, t("x")).index, 0);
});

test("insertNext on a queued song jumps to it and adds no copy", () => {
  const q = [t("a"), t("b"), t("c")];
  const r = insertNext(q, 0, t("c"));
  assert.deepEqual(ids(r.queue), ["a", "b", "c"]);
  assert.equal(r.index, 2);
});

test("addToQueue next and end", () => {
  const q = [t("a"), t("b")];
  assert.deepEqual(ids(addToQueue(q, 0, t("x"), "next")), ["a", "x", "b"]);
  assert.deepEqual(ids(addToQueue(q, 0, t("x"), "end")), ["a", "b", "x"]);
});

test("addToQueue keeps one copy", () => {
  const q = [t("a"), t("b"), t("c")];
  assert.deepEqual(ids(addToQueue(q, 0, t("b"), "end")), ["a", "b", "c"]);
  assert.deepEqual(ids(addToQueue(q, 0, t("c"), "next")), ["a", "c", "b"]);
});

test("addMany skips songs that are queued and repeats in the list, and counts them", () => {
  const r = addMany([t("a"), t("b")], [t("b"), t("c"), t("c"), t("d"), t("a")]);
  assert.deepEqual(ids(r.queue), ["a", "b", "c", "d"]);
  assert.equal(r.added, 2);
  assert.equal(r.skipped, 3);
  assert.equal(addMany([t("a")], [t("a")]).added, 0);
});

test("unique keeps the first copy", () => {
  assert.deepEqual(ids(unique([t("a"), t("b"), t("a"), t("c"), t("b")])), ["a", "b", "c"]);
});

test("notices say what was added and skipped", () => {
  assert.equal(addedNotice(1, 0), "Added to queue.");
  assert.equal(addedNotice(3, 0), "Added 3 songs to queue.");
  assert.equal(addedNotice(0, 1), "Already in the queue.");
  assert.equal(addedNotice(0, 4), "All 4 songs are already in the queue.");
  assert.equal(addedNotice(2, 1), "Added 2 songs to queue. 1 was already there.");
  assert.equal(addedNotice(1, 3), "Added to queue. 3 were already there.");
});

test("Next puts a new song right after the current one", () => {
  const r = placeNext([t("a"), t("b")], 0, t("x"));
  assert.deepEqual(ids(r.queue), ["a", "x", "b"]);
  assert.equal(r.status, "added");
  assert.equal(r.cur, 0);
  assert.equal(r.at, 1);
});

test("Next on the song that is playing changes nothing", () => {
  const q = [t("a"), t("b"), t("c")];
  const r = placeNext(q, 1, t("b"));
  assert.equal(r.status, "playing");
  assert.equal(r.queue, q);
  assert.equal(r.cur, 1);
});

test("Next on the song that is already next changes nothing", () => {
  const q = [t("a"), t("b"), t("c")];
  const r = placeNext(q, 0, t("b"));
  assert.equal(r.status, "kept");
  assert.deepEqual(ids(r.queue), ["a", "b", "c"]);
});

test("Next moves a song from after the current one, and the current place stays", () => {
  const r = placeNext([t("a"), t("b"), t("c"), t("d")], 1, t("d"));
  assert.deepEqual(ids(r.queue), ["a", "b", "d", "c"]);
  assert.equal(r.cur, 1);
  assert.equal(r.at, 2);
  assert.equal(r.from, 3);
  assert.equal(r.status, "moved");
});

test("Next moves a song from before the current one, and the current place follows the current song", () => {
  const q = [t("a"), t("b"), t("c"), t("d")];
  const r = placeNext(q, 2, t("a"));
  assert.deepEqual(ids(r.queue), ["b", "c", "a", "d"]);
  assert.equal(r.queue[r.cur].id, "c");
  assert.equal(r.cur, 1);
  assert.equal(r.at, 2);
  assert.equal(r.status, "moved");
});

test("Next with nothing playing puts the song first", () => {
  const r = placeNext([t("a"), t("b")], -1, t("b"));
  assert.deepEqual(ids(r.queue), ["b", "a"]);
  assert.equal(r.cur, -1);
  assert.equal(placeNext([t("a")], -1, t("x")).at, 0);
});

test("Next returns the queued song, so Start next can find it by reference", () => {
  const q = [t("a"), t("b"), t("c")];
  const r = placeNext(q, 0, t("c"));
  assert.equal(r.item, q[2]);
  assert.equal(r.queue[1], q[2]);
});

test("places in the history follow a song that moved from before the current one", () => {
  // a b c d with c playing, then a goes after c: b c a d. History holds old places.
  const history = [0, 1, 2, 3];
  assert.deepEqual(history.map((h) => followMove(h, 0, 2)), [2, 0, 1, 3]);
});

test("places in the history follow a song that moved from after the current one", () => {
  // a b c d with b playing, then d goes after b: a b d c.
  const history = [0, 1, 2, 3];
  assert.deepEqual(history.map((h) => followMove(h, 3, 2)), [0, 1, 3, 2]);
});

test("places in the history follow an insert", () => {
  assert.deepEqual([0, 1, 2].map((h) => followInsert(h, 1)), [0, 2, 3]);
});

test("a saved queue with repeats keeps the first copy of each song", () => {
  const r = dedupeSaved([t("a"), t("b"), t("a"), t("c"), t("b")], 3);
  assert.deepEqual(ids(r.queue), ["a", "b", "c"]);
  assert.equal(r.queue[r.current].id, "c");
});

test("a saved queue keeps the copy that is playing, so the current song does not change", () => {
  const q = [t("a"), t("b"), t("a"), t("c")];
  const r = dedupeSaved(q, 2);
  assert.deepEqual(ids(r.queue), ["b", "a", "c"]);
  assert.equal(r.queue[r.current], q[2]);
  assert.equal(r.current, 1);
});

test("a saved queue with no repeats and nothing playing stays as it is", () => {
  const r = dedupeSaved([t("a"), t("b")], -1);
  assert.deepEqual(ids(r.queue), ["a", "b"]);
  assert.equal(r.current, -1);
  assert.deepEqual(dedupeSaved([], -1), { queue: [], current: -1 });
});

test("volume stays between 0 and 100", () => {
  assert.equal(clampVolume(140), 100);
  assert.equal(applyVolume(90, { delta: 15 }), 100);
  assert.equal(applyVolume(10, { delta: -15 }), 0);
  assert.equal(applyVolume(10, { set: 55.4 }), 55);
  assert.equal(applyVolume(10, {}), 10);
});

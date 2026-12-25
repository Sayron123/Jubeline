import { test } from "node:test";
import assert from "node:assert/strict";
import { addHistory, historyKey, historyToSend, historyWaits, isLiked, mergeHistory, mergeLikes, mergePlaylists, setLike, toUpload } from "./merge.ts";
import type { HistoryItem, Plist, Track } from "@/shared/lib/types";

const t = (id: string): Track => ({ id, title: id, channel: "c", thumb: "" });
const pl = (id: string, name: string, updatedAt?: number, deleted?: boolean): Plist => ({ id, name, tracks: [], updatedAt, deleted });

test("newest playlist wins and tie goes to the server", () => {
  const m = mergePlaylists([pl("a", "local", 5), pl("b", "local-b", 1)], [pl("a", "remote", 3), pl("b", "remote-b", 1), pl("c", "only-remote", 2)]);
  const by = Object.fromEntries(m.map((p) => [p.id, p.name]));
  assert.deepEqual(by, { a: "local", b: "remote-b", c: "only-remote" });
});

test("a newer delete beats an older edit and syncs back", () => {
  const remote = [pl("a", "x", 3)];
  const local = [pl("a", "x", 9, true)];
  const m = mergePlaylists(local, remote);
  assert.equal(m[0].deleted, true);
  assert.deepEqual(toUpload(m, remote, (p) => p.id).map((p) => p.id), ["a"]);
});

test("a playlist from before sync (no stamp) still uploads when the server lacks it", () => {
  const m = mergePlaylists([pl("a", "old")], []);
  assert.equal(toUpload(m, [], (p) => p.id).length, 1);
  assert.equal(toUpload(m, [pl("a", "old", 0)], (p) => p.id).length, 0);
});

test("likes merge per song and un-like wins when newer", () => {
  const local = setLike([], t("aaaaaaaaaaa"), false, 10);
  const remote = [{ track: t("aaaaaaaaaaa"), liked: true, updatedAt: 5 }];
  const m = mergeLikes(local, remote);
  assert.equal(isLiked(m, "aaaaaaaaaaa"), false);
});

test("history merges, de-duplicates, sorts newest first and caps at 200", () => {
  const mk = (id: string, at: number): HistoryItem => ({ track: t(id), at });
  const a = [mk("x", 1), mk("y", 2)];
  const b = [mk("y", 2), mk("z", 3)];
  assert.deepEqual(mergeHistory(a, b).map((h) => h.track.id), ["z", "y", "x"]);
  const many = Array.from({ length: 300 }, (_, i) => mk(`v${i}`, i));
  assert.equal(mergeHistory(many, []).length, 200);
  assert.equal(mergeHistory(many, [])[0].at, 299);
});

const at = (id: string, at: number): HistoryItem => ({ track: t(id), at });
const plays = (list: HistoryItem[]) => list.map((h) => `${h.track.id}@${h.at}`);

test("a looping song is one history entry, however long it loops", () => {
  let h = addHistory([], at("x", 1000));
  for (const later of [5000, 20_000, 3_600_000]) h = addHistory(h, at("x", later));
  assert.deepEqual(plays(h), ["x@1000"]);
});

test("a song is logged again after a different song plays", () => {
  let h = addHistory([], at("x", 1));
  h = addHistory(h, at("y", 2));
  h = addHistory(h, at("x", 3));
  assert.deepEqual(plays(h), ["x@3", "y@2", "x@1"]);
});

test("two devices that sync agree on the same history", () => {
  const a = [at("y", 40), at("x", 10)];
  const b = [at("x", 20), at("w", 5)];
  assert.deepEqual(plays(mergeHistory(a, b)), ["y@40", "x@10", "w@5"]);
  assert.deepEqual(mergeHistory(a, b), mergeHistory(b, a));
  const once = mergeHistory(a, b);
  assert.deepEqual(mergeHistory(once, b), once);
});

test("different songs with the same time are not doubled", () => {
  const both = [at("x", 1), at("y", 1)];
  assert.equal(mergeHistory(both, [...both].reverse()).length, 2);
});

test("repeats do not use up the 200 entries", () => {
  const loops = Array.from({ length: 300 }, (_, i) => at("x", 1000 + i));
  assert.deepEqual(plays(mergeHistory(loops, [at("y", 1)])), ["x@1000", "y@1"]);
});

const kid = (id: string, time: number): HistoryItem => ({ track: { ...t(id), checked: 1, kids: true }, at: time });

test("a video made for kids is never put in the history, and one already there goes away", () => {
  const list = [at("x", 1)];
  assert.equal(addHistory(list, kid("k", 2)), list);
  assert.deepEqual(plays(mergeHistory([kid("k", 2), at("x", 1)], [kid("k", 3)])), ["x@1"]);
});

test("a play is uploaded only once YouTube said that it is not made for kids", () => {
  const ok = { track: { ...t("ok"), checked: 5 }, at: 3 };
  const list = [at("new", 4), ok, kid("k", 2)];
  assert.deepEqual(historyToSend(list, new Map(), 10), [ok]);
  assert.deepEqual(historyToSend(list, new Map([[historyKey(ok), 5]]), 10), []);
  assert.deepEqual(historyToSend(list, new Map([[historyKey(ok), 4]]), 10), [ok]);
});

test("signing out knows of a play that still waits, but not of one the server has", () => {
  assert.equal(historyWaits([at("new", 4)], new Map()), true);
  assert.equal(historyWaits([at("new", 4)], new Map([["new@4", 0]])), false);
  assert.equal(historyWaits([], new Map()), false);
});

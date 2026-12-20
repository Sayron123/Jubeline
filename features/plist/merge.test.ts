import { test } from "node:test";
import assert from "node:assert/strict";
import { addHistory, isLiked, mergeHistory, mergeLikes, mergePlaylists, setLike, toUpload } from "./merge.ts";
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

test("a song replayed within 10 seconds is one history entry", () => {
  let h = addHistory([], { track: t("x"), at: 1000 });
  h = addHistory(h, { track: t("x"), at: 5000 });
  assert.equal(h.length, 1);
  h = addHistory(h, { track: t("x"), at: 20000 });
  assert.equal(h.length, 2);
});

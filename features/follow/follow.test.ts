import { test } from "node:test";
import assert from "node:assert/strict";
import { KEEP_MS } from "../plist/age.ts";
import { FRESH_MS } from "../plist/fresh.ts";
import { fit, followed, isFollowed, mergeFollows, readFollows, rename, ROWS, setFollow } from "./follow.ts";
import type { Follow, Track } from "@/shared/lib/types";

const chan = (n: number) => "UC" + String(n).padStart(22, "c");
const NOW = Date.now();
const song = (checked?: number): Track => ({ id: "vvvvvvvvvvv", title: "T", channel: "Artist", thumb: "", channelId: chan(1), ...(checked && { checked }) });
const row = (n: number, more: Partial<Follow> = {}): Follow => ({ id: chan(n), name: "Old", thumb: "p", checked: NOW - 1000, following: true, updatedAt: 5, ...more });

test("follow, stop and follow again, with one row for each artist", () => {
  let list = setFollow([], chan(1), true, song(NOW), 10);
  assert.deepEqual(list, [{ id: chan(1), name: "Artist", thumb: "", checked: NOW, following: true, updatedAt: 10 }]);
  list = setFollow(list, chan(1), false, undefined, 10);
  assert.equal(isFollowed(list, chan(1)), false);
  assert.equal(list[0].updatedAt, 11, "a change always counts as newer, also when the clock stands still");
  list = setFollow(list, chan(1), true, undefined, 20);
  assert.deepEqual([list.length, followed(list).length, list[0].name], [1, 1, "Artist"]);
  assert.equal(isFollowed(list, undefined), false);
});

test("a name of unknown age is not kept", () => {
  assert.deepEqual(setFollow([], chan(1), true, song(), 10)[0], { id: chan(1), name: "", thumb: "", checked: undefined, following: true, updatedAt: 10 });
});

test("the newest change wins between devices", () => {
  const off = row(1, { following: false, updatedAt: 9 });
  assert.equal(mergeFollows([row(1)], [off])[0].following, false);
  assert.equal(mergeFollows([row(1, { updatedAt: 10 })], [off])[0].following, true);
  assert.equal(mergeFollows([row(1)], [row(2)]).length, 2);
});

test("rows of artists no longer followed go first when there are too many", () => {
  const many = Array.from({ length: ROWS }, (_, i) => row(i + 10, { following: i < 50, updatedAt: i }));
  const list = setFollow(many, chan(1), true, undefined, 1);
  assert.equal(list.length, ROWS);
  assert.equal(followed(list).length, 51);
});

test("names and pictures go before they are 30 days old, the artist stays", () => {
  const old = row(1, { checked: NOW - KEEP_MS });
  assert.deepEqual(fit(old, NOW), { id: chan(1), name: "", thumb: "", following: true, updatedAt: 5 });
  assert.equal(fit(row(1), NOW).name, "Old");
  assert.equal(fit(row(1, { checked: undefined }), NOW).name, "");
  assert.equal(readFollows([old], NOW)[0].name, "");
});

test("bad saved data is left out", () => {
  assert.deepEqual(readFollows("x"), []);
  assert.deepEqual(readFollows([null, 5, { id: "x", updatedAt: 1 }, { id: chan(1) }]), []);
  assert.deepEqual(readFollows([row(1)], NOW), [row(1)]);
});

test("new names are put in, and opening the page again changes nothing", () => {
  const news = (name: string, checked = NOW) => [{ artist: { id: chan(1), name, thumb: "p" }, videos: [], checked }];
  const list = [row(1), row(2)];
  const next = rename(list, news("New"));
  assert.deepEqual([next[0].name, next[0].checked, next[0].updatedAt, next[1] === list[1]], ["New", NOW, 6, true]);
  assert.equal(rename(next, news("New")), next);
  assert.equal(rename(next, news("New", NOW + 1000)), next, "only a little newer");
  assert.equal(rename(next, news("Older", NOW - 1)), next);
  assert.equal(rename(next, news("New", NOW + FRESH_MS))[0].checked, NOW + FRESH_MS, "close to its limit");
});

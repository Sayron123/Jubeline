import test from "node:test";
import assert from "node:assert/strict";
import { clearOf, fits, onRoom, pageOf, partsOf, readShelf, shelve, tabOf, type View } from "./phone.ts";

const VIEWS: View[] = ["home", "search", "library", "playlists", "likes", "history", "queue", "puff", "account"];

test("with a song playing, the video is on every page and the small bar on every page except Home", () => {
  for (const view of VIEWS) assert.deepEqual(partsOf(view, true, true), { video: true, mini: view !== "home" }, view);
});

test("with nothing loaded, the pages get the whole screen and Home shows a picture", () => {
  for (const view of VIEWS) assert.deepEqual(partsOf(view, false, false), { video: view === "home", mini: false }, view);
});

test("a song left from the last visit can be started from the small bar, without a video yet", () => {
  assert.deepEqual(partsOf("library", false, true), { video: false, mini: true });
});

test("the library page holds playlists, likes, history and the queue", () => {
  assert.deepEqual(VIEWS.filter((v) => pageOf(v) === "library"), ["library", "playlists", "likes", "history", "queue"]);
});

test("every view has a tab on a PC", () => {
  assert.equal(tabOf("home"), "search");
  assert.equal(tabOf("library"), "playlists");
  assert.equal(tabOf("history"), "history");
});

const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height });

test("the video needs 200 by 200 pixels in sight", () => {
  const page = box(0, 0, 320, 568);
  assert.equal(fits(box(0, 52, 320, 200), page), true);
  assert.equal(fits(box(0, 52, 320, 199.7), page), true, "rounding");
  assert.equal(fits(box(0, 52, 320, 180), page), false);
  assert.equal(fits(box(0, 0, 300, 360), box(0, 0, 740, 160)), false, "keyboard of a phone held sideways");
});

test("pop-ups go under the video, or beside it on a phone held sideways", () => {
  assert.deepEqual(clearOf(null, box(0, 0, 390, 844)), { top: 0, left: 0 });
  assert.deepEqual(clearOf(box(0, 56, 390, 219), box(0, 0, 390, 844)), { top: 275, left: 0 });
  assert.deepEqual(clearOf(box(72, 0, 324, 360), box(0, 0, 780, 360)), { top: 0, left: 396 });
  assert.deepEqual(clearOf(box(0, 356, 390, 200), box(0, 300, 390, 400)), { top: 256, left: 0 }, "a page moved by the keyboard");
});

test("a song waits while the video has no room, and only then", () => {
  assert.deepEqual(onRoom(false, { sounding: true, held: false }), { step: "pause", held: true });
  assert.deepEqual(onRoom(true, { sounding: false, held: true }), { step: "resume", held: false });
  assert.deepEqual(onRoom(false, { sounding: false, held: false }), { step: "none", held: false });
  assert.deepEqual(onRoom(true, { sounding: false, held: false }), { step: "none", held: false }, "paused by the person");
  assert.deepEqual(onRoom(false, { sounding: true, held: true }), { step: "pause", held: true }, "started again meanwhile");
  assert.deepEqual(onRoom(false, { sounding: true, held: false, floating: true }), { step: "pause", held: true });
  assert.deepEqual(onRoom(true, { sounding: false, held: true, floating: true }), { step: "none", held: true }, "no flicker");
});

test("the library remembers how it is shown and survives bad data", () => {
  assert.deepEqual(readShelf(null), { grid: true, sort: "recent" });
  assert.deepEqual(readShelf("{oops"), { grid: true, sort: "recent" });
  assert.deepEqual(readShelf('{"grid":false,"sort":"name"}'), { grid: false, sort: "name" });
  assert.deepEqual(readShelf('{"grid":1,"sort":"plays"}'), { grid: true, sort: "recent" });
});

test("playlists are found and sorted by what they hold", () => {
  const song = { id: "a", title: "A", channel: "", thumb: "" };
  const lists = [
    { id: "1", name: "Mix 10", tracks: [song], updatedAt: 1 },
    { id: "2", name: "Mix 2", tracks: [], updatedAt: 3 },
    { id: "3", name: "Calm", tracks: [song, song], updatedAt: 2 },
  ];
  const order = (...args: [Parameters<typeof shelve>[1], string?]) => shelve(lists, ...args).map((l) => l.id).join("");
  assert.equal(order("recent"), "231");
  assert.equal(order("name"), "321");
  assert.equal(order("songs"), "312");
  assert.equal(order("name", " MIX "), "21");
  assert.equal(lists[0].id, "1", "the saved order stays");
});

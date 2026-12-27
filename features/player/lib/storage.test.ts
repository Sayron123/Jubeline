import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { forget, load, save, EMPTY, PICTURES } from "./storage.ts";

/** Stands in for localStorage until the test ends. */
function memory(ctx: TestContext, room = Infinity) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const mem = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => mem.get(key) ?? null,
      setItem: (key: string, value: string) => {
        const used = [...mem].reduce((sum, [k, v]) => sum + (k === key ? 0 : k.length + v.length), 0);
        if (used + key.length + value.length > room) throw new DOMException("full", "QuotaExceededError");
        mem.set(key, value);
      },
      removeItem: (key: string) => mem.delete(key),
    },
  });
  ctx.after(() => {
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  return mem;
}

const picture = "data:image/webp;base64," + "A".repeat(4000);
const withPicture = (songs = 1) => ({
  ...EMPTY,
  playlists: [
    { id: "p", name: "Marvel", tracks: Array.from({ length: songs }, (_, i) => ({ id: "s" + i, title: "Song", channel: "", thumb: "" })), updatedAt: 1, picture, pictureAt: 5 },
    { id: "q", name: "Plain", tracks: [], updatedAt: 1 },
  ],
});

test("a picture is saved apart from the library and written only when it changes", (ctx) => {
  const mem = memory(ctx);
  load();
  save(withPicture());
  assert.ok(!mem.get("jubeline:v1")!.includes("data:image"));
  assert.deepEqual(load(), withPicture());
  save(withPicture());
  mem.set(PICTURES, "untouched");
  save({ ...withPicture(), volume: 10 });
  assert.equal(mem.get(PICTURES), "untouched");
  save({ ...withPicture(), playlists: [] });
  assert.equal(mem.has(PICTURES), false);
});

test("a full storage drops pictures, never playlists", (ctx) => {
  const mem = memory(ctx, 6000);
  load();
  save(withPicture());
  assert.ok(mem.has(PICTURES));
  save(withPicture(60));
  assert.equal(load().playlists[0].tracks.length, 60);
  assert.equal(load().playlists[0].name, "Marvel");
  assert.equal(load().playlists[0].picture, undefined);
});

test("a guest's pictures move to the account with the library, and signing out removes them", (ctx) => {
  const mem = memory(ctx);
  load();
  save(withPicture());
  assert.deepEqual(load("me"), withPicture());
  assert.deepEqual(load("me"), withPicture());
  assert.deepEqual([...mem.keys()].sort(), ["jubeline:pictures:me", "jubeline:v1:me"]);
  forget("me");
  assert.equal(mem.size, 0);
});

test("a guest's library moves to the account without room for two copies", (ctx) => {
  const mem = memory(ctx, 9000);
  load();
  save(withPicture(60));
  assert.ok(mem.has(PICTURES));
  assert.deepEqual(load("me"), withPicture(60));
  assert.equal(mem.has("jubeline:v1"), false);
  save({ ...withPicture(60), volume: 7 }, "me");
  assert.equal(load("me").volume, 7);
});

test("a library that can't move stays with the guest, and is still used", (ctx) => {
  const mem = memory(ctx);
  load();
  save(withPicture(60));
  const full = mem.get("jubeline:v1")!.length + "jubeline:v1".length;
  const set = localStorage.setItem;
  localStorage.setItem = (key, value) => {
    if (key.length + value.length > full) throw new DOMException("full", "QuotaExceededError");
    set(key, value);
  };
  assert.equal(load("me").playlists[0].tracks.length, 60);
  assert.ok(mem.has("jubeline:v1"));
});

test("pictures stay when the library has no room even without them", (ctx) => {
  const mem = memory(ctx, 6000);
  load();
  save(withPicture());
  save(withPicture(400));
  assert.ok(mem.has(PICTURES));
  assert.equal(load().playlists[0].tracks.length, 1);
});

test("old signed-in caches stay with their owner and guests keep a separate queue", (ctx) => {
  const mem = memory(ctx);
  const track = { id: "abc", title: "Song", channel: "Artist", thumb: "" };
  const data = { ...EMPTY, queue: [track], current: 0, playlists: [{ id: "mine", name: "Private", tracks: [track] }] };
  mem.set("jubeline:sync-owner", "first");
  mem.set("jubeline:v1", JSON.stringify(data));
  assert.deepEqual(load(), EMPTY);
  assert.deepEqual(load("other"), EMPTY);
  assert.deepEqual(load("first"), data);
  save({ ...EMPTY, volume: 42 });
  save({ ...EMPTY, volume: 16 }, "other");
  assert.equal(load().volume, 42);
  assert.equal(load("new").volume, 42);
  assert.deepEqual(load(), EMPTY);
  assert.deepEqual(load("next"), EMPTY);
  assert.equal(load("other").volume, 16);
  assert.deepEqual(load("first"), data);
});

test("a library saved before playlist folders still loads, with looped plays joined", (ctx) => {
  const mem = memory(ctx);
  const song = (id: string) => ({ id, title: id, channel: "", thumb: "" });
  const playlists = [{ id: "no-stamp", name: "Old", tracks: [song("a"), song("a"), song("b")] }];
  const likes = [{ track: song("a"), liked: true, updatedAt: 3 }];
  const plays = [40, 30, 20].map((at) => ({ track: song("a"), at }));
  const old = { queue: [song("a")], current: 0, volume: 50, shuffle: true, repeat: "one", playlists, likes, history: [...plays, { track: song("b"), at: 10 }] };
  mem.set("jubeline:v1", JSON.stringify(old));
  const lib = load();
  assert.deepEqual({ ...lib, history: null }, { ...old, history: null, follows: [] });
  assert.deepEqual(lib.history.map((h) => [h.track.id, h.at]), [["a", 20], ["b", 10]]);
  save(lib);
  assert.deepEqual(load(), lib);
});

test("a video size saved by the Small video button is cleaned up", (ctx) => {
  const mem = memory(ctx);
  mem.set("jubeline:video", "small");
  assert.deepEqual(load(), EMPTY);
  assert.equal(mem.has("jubeline:video"), false);
});

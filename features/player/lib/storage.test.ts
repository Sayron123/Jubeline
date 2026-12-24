import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { load, save, EMPTY } from "./storage.ts";

/** Stands in for localStorage until the test ends. */
function memory(ctx: TestContext) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const mem = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => mem.get(key) ?? null,
      setItem: (key: string, value: string) => mem.set(key, value),
      removeItem: (key: string) => mem.delete(key),
    },
  });
  ctx.after(() => {
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  return mem;
}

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
  assert.deepEqual({ ...lib, history: null }, { ...old, history: null });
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

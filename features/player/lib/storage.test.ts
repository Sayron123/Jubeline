import { test } from "node:test";
import assert from "node:assert/strict";
import { load, save, EMPTY } from "./storage.ts";

test("old signed-in caches stay with their owner and guests keep a separate queue", (ctx) => {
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

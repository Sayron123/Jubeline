import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMiniCmd, parseMiniState } from "./mini-link.ts";

const track = { id: "dQw4w9WgXcQ", title: "Song", channel: "Chan", thumb: "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg" };

test("the mini window may only press the buttons it has", () => {
  assert.deepEqual(parseMiniCmd({ t: "toggle" }), { t: "toggle" });
  assert.deepEqual(parseMiniCmd({ t: "like" }), { t: "like" });
  assert.deepEqual(parseMiniCmd({ t: "volume", set: 140 }), { t: "volume", set: 100 });
  assert.deepEqual(parseMiniCmd({ t: "repeat", mode: "one" }), { t: "repeat", mode: "one" });
  assert.equal(parseMiniCmd({ t: "play", track }), null);
  assert.equal(parseMiniCmd({ t: "queue", track }), null);
  assert.equal(parseMiniCmd({ t: "seek", to: 3 }), null);
  assert.equal(parseMiniCmd({ t: "shuffle", on: "yes" }), null);
  assert.equal(parseMiniCmd(null), null);
  assert.equal(parseMiniCmd("toggle"), null);
});

test("the state is checked and trimmed before it is shown", () => {
  const s = parseMiniState({ playing: true, track: { ...track, title: "x".repeat(500) }, time: 12, duration: 200, volume: 70, shuffle: false, repeat: "all", liked: true, extra: 1 });
  assert.equal(s?.track?.title.length, 200);
  assert.deepEqual(Object.keys(s!).sort(), ["duration", "liked", "playing", "repeat", "shuffle", "time", "track", "volume"]);
  assert.equal(s?.liked, true);
  assert.equal(parseMiniState({ playing: true, track: { id: "bad" } }), null);
  assert.equal(parseMiniState({ track: null, liked: "yes" })?.liked, false);
  assert.equal(parseMiniState(null), null);
});

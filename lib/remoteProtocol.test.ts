import { test } from "node:test";
import assert from "node:assert/strict";
import { HEARTBEAT_MS, OFFLINE_AFTER_MS, buildState, parseCmd, parseState, pcOffline } from "./remoteProtocol.ts";

const track = { id: "dQw4w9WgXcQ", title: "Song", channel: "Chan", thumb: "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg" };

test("accepts good commands and clamps numbers", () => {
  assert.deepEqual(parseCmd({ t: "toggle" }), { t: "toggle" });
  assert.deepEqual(parseCmd({ t: "volume", set: 150 }), { t: "volume", set: 100 });
  assert.deepEqual(parseCmd({ t: "seek", to: -5 }), { t: "seek", to: 0 });
  assert.deepEqual(parseCmd({ t: "play", track }), { t: "play", track });
  assert.deepEqual(parseCmd({ t: "repeat", mode: "one" }), { t: "repeat", mode: "one" });
});

test("rejects bad commands", () => {
  assert.equal(parseCmd(null), null);
  assert.equal(parseCmd({ t: "rm -rf" }), null);
  assert.equal(parseCmd({ t: "seek", to: "10" }), null);
  assert.equal(parseCmd({ t: "volume", set: NaN }), null);
  assert.equal(parseCmd({ t: "play", track: { ...track, id: "bad id" } }), null);
  assert.equal(parseCmd({ t: "repeat", mode: "forever" }), null);
});

test("drops thumbnails that are not YouTube image hosts", () => {
  const c = parseCmd({ t: "queue", track: { ...track, thumb: "https://evil.example/x.png" } });
  assert.equal(c && c.t === "queue" ? c.track.thumb : "x", "");
});

test("state round trip keeps the queue window", () => {
  const q = Array.from({ length: 50 }, (_, i) => ({ ...track, id: `aaaaaaaaa${String(i).padStart(2, "0")}`, title: `S${i}` }));
  const s = buildState({ playing: true, queue: q, current: 10, time: 12.4, duration: 200, volume: 70, shuffle: false, repeat: "all" });
  assert.equal(s.track?.title, "S10");
  assert.equal(s.queue.length, 30);
  assert.equal(s.queueLength, 50);
  const back = parseState(JSON.parse(JSON.stringify(s)));
  assert.equal(back?.track?.title, "S10");
  assert.equal(back?.repeat, "all");
});

test("PC counts as offline after 3 seconds without state", () => {
  assert.equal(OFFLINE_AFTER_MS, 3000);
  assert.ok(HEARTBEAT_MS * 2 < OFFLINE_AFTER_MS);
  assert.equal(pcOffline(null, 1000), true);
  assert.equal(pcOffline(1000, 3900), false);
  assert.equal(pcOffline(1000, 4001), true);
});

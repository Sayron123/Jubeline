import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { makeHum, queryOf, readSongs, type HumDeps } from "./session.ts";
import type { HumSong } from "./types.ts";
import { checkWav } from "./wav.ts";

const SONG: HumSong = { title: "Yellow", artist: "Coldplay", match: "strong" };
const TRACK = { id: "abcdefghi_1", title: "Yellow", channel: "Coldplay", thumb: "" };
const tick = () => new Promise((r) => setImmediate(r));

function setup(o: Partial<HumDeps> & { playing?: boolean } = {}) {
  const log = { opened: 0, stopped: 0, sent: [] as Uint8Array[], finds: 0, said: [] as string[] };
  const music = { on: o.playing ?? true };
  let micOn: (pcm: ArrayBuffer, level: number) => void = () => {};
  let owner = false;
  let told = true;
  const hum = makeHum({
    mic: async (onPcm) => (log.opened++, (micOn = onPcm), { stop: () => void log.stopped++ }),
    claim: () => (owner ? null : ((owner = true), () => void (owner = false))),
    gate: () => 0.01,
    send: async (wav) => (log.sent.push(wav), [SONG]),
    find: async () => (log.finds++, TRACK),
    hold: () => music.on && !(music.on = false),
    resume: () => void (music.on = true),
    told: () => told,
    tell: () => void (told = true),
    notify: (t) => void (t && log.said.push(t)),
    ...o,
  });
  /** Records for some seconds. */
  const sing = (seconds: number, level = 0.2) => {
    for (let i = 0; i < seconds * 10; i++) micOn(new Int16Array(1600).fill(900).buffer, level);
  };
  return { hum, log, music, sing, forget: () => (told = false), taken: () => owner };
}

test("the first press only says where the recording goes", async () => {
  const { hum, log, music, forget } = setup();
  forget();
  hum.start();
  assert.equal(hum.get().at, "ready");
  assert.deepEqual([log.opened, music.on], [0, true]);
  hum.agree();
  await tick();
  assert.deepEqual([log.opened, music.on], [1, false]);
  hum.cancel();
  hum.start();
  assert.equal(hum.get().at, "opening");
  hum.cancel();
});

test("it stops by itself after 12 seconds, gives the music back and finds songs", async () => {
  const { hum, log, music, sing, taken } = setup();
  hum.start();
  await tick();
  sing(1);
  assert.deepEqual(hum.get(), { at: "listening", left: 11, enough: false });
  hum.enough(); // too early
  assert.equal(hum.get().at, "listening");
  sing(11);
  assert.equal(hum.get().at, "looking");
  assert.deepEqual([log.stopped, music.on, taken()], [1, true, false]);
  await tick();
  assert.deepEqual(hum.get(), { at: "found", songs: [SONG], picking: -1 });
  assert.equal(checkWav(log.sent[0]), "ok");
  assert.equal(log.sent[0].length, 44 + 12 * 32_000);
});

test("Search now works after 3 seconds, and fast double presses do one search", async () => {
  const { hum, log, sing } = setup();
  hum.start();
  hum.start();
  await tick();
  hum.start();
  sing(3);
  hum.enough();
  hum.enough();
  hum.start();
  await tick();
  assert.deepEqual([log.opened, log.stopped, log.sent.length], [1, 1, 1]);
});

test("silence is never sent", async () => {
  const { hum, log, sing, music } = setup();
  hum.start();
  await tick();
  sing(12, 0.001);
  assert.match((hum.get() as { text: string }).text, /Nothing heard/);
  assert.deepEqual([log.sent.length, log.stopped, music.on], [0, 1, true]);
});

test("cancel at every step closes the microphone and brings the music back", async () => {
  let open!: (m: { stop: () => void }) => void;
  let stopped = 0;
  const late = setup({ mic: () => new Promise((r) => (open = r)) });
  late.hum.start();
  late.hum.cancel(); // the browser still asks for permission
  assert.deepEqual([late.hum.get().at, late.music.on, late.taken()], ["off", true, false]);
  open({ stop: () => void stopped++ });
  await tick();
  assert.deepEqual([stopped, late.hum.get().at], [1, "off"]);

  let signal!: AbortSignal;
  const { hum, log, music, sing, taken } = setup({ send: (_, s) => ((signal = s), new Promise((r) => s.addEventListener("abort", () => r([SONG])))) });
  hum.start();
  await tick();
  sing(2);
  hum.cancel();
  assert.deepEqual([hum.get().at, log.stopped, music.on, taken()], ["off", 1, true, false]);
  hum.start();
  await tick();
  sing(4);
  hum.enough();
  hum.leave();
  await tick();
  assert.deepEqual([hum.get().at, signal.aborted, log.stopped], ["off", true, 2]);
});

test("in the Android app's window or out of sight the microphone goes off, and forgotten music stays off", async () => {
  let open!: (m: { stop: () => void }) => void;
  for (const forgotten of [false, true]) {
    const { hum, log, music, sing, taken } = setup();
    hum.start();
    await tick();
    sing(2);
    if (forgotten) hum.forget();
    hum.seen(false);
    assert.deepEqual([hum.get().at, log.stopped, music.on, taken()], ["off", 1, false, false]);
    hum.seen(true);
    assert.equal(music.on, !forgotten);

    // The same while the question about the microphone is still open.
    const late = setup({ mic: () => new Promise((r) => (open = r)) });
    let stopped = 0;
    late.hum.start();
    if (forgotten) late.hum.forget();
    late.hum.seen(false);
    open({ stop: () => void stopped++ });
    await tick();
    assert.deepEqual([late.hum.get().at, stopped, late.music.on, late.taken()], ["off", 1, false, false]);
    late.hum.seen(true);
    assert.equal(late.music.on, !forgotten);
  }
});

test("music that was not playing stays off, and music that starts meanwhile waits", async () => {
  const { hum, music } = setup({ playing: false });
  assert.equal(hum.mustWait(), false);
  hum.start();
  await tick();
  hum.cancel();
  assert.equal(music.on, false);
  hum.start();
  await tick();
  assert.equal(hum.mustWait(), true);
  hum.cancel();
  assert.equal(music.on, true);
});

test("a hidden window stops the microphone, and the music waits until it is back", async () => {
  const { hum, log, music } = setup();
  hum.start();
  await tick();
  hum.seen(false);
  assert.deepEqual([hum.get().at, log.stopped, music.on], ["off", 1, false]);
  hum.seen(true);
  assert.equal(music.on, true);
});

test("a closed player gives nothing back", async () => {
  const { hum, log, music } = setup();
  hum.start();
  await tick();
  hum.dispose();
  assert.deepEqual([log.stopped, music.on], [1, false]);
});

test("each failure has its own message, and try again is one press", async () => {
  const denied = setup({ mic: async () => { throw new DOMException("no", "NotAllowedError"); } });
  denied.hum.start();
  await tick();
  assert.match((denied.hum.get() as { text: string }).text, /may not use the microphone/);
  assert.deepEqual([denied.music.on, denied.taken()], [true, false]);

  const missing = setup({ mic: async () => { throw new DOMException("no", "OverconstrainedError"); } });
  missing.hum.start();
  await tick();
  assert.match((missing.hum.get() as { text: string }).text, /didn’t start/);

  const taken = setup({ claim: () => null });
  taken.hum.start();
  assert.match((taken.hum.get() as { text: string }).text, /in use/);
  assert.deepEqual([taken.log.opened, taken.music.on], [0, true]);

  const answers: (HumSong[] | { text: string } | Error)[] = [[], { text: "Daily limit" }, new Error("late"), [SONG]];
  const { hum, sing } = setup({ send: async () => { const a = answers.shift()!; if (a instanceof Error) throw a; return a; } });
  for (const want of [/No match/, /Daily limit/, /too long/, null]) {
    hum.start();
    await tick();
    sing(4);
    hum.enough();
    await tick();
    if (want) assert.match((hum.get() as { text: string }).text, want);
    else assert.equal(hum.get().at, "found");
  }
});

test("a microphone that sends nothing does not hang", async (ctx: TestContext) => {
  ctx.mock.timers.enable({ apis: ["setTimeout"] });
  const { hum, log } = setup();
  hum.start();
  await tick();
  ctx.mock.timers.tick(16_000);
  assert.deepEqual([hum.get().at, log.stopped], ["problem", 1]);
});

test("a picked song is found once, and only one at a time", async () => {
  const { hum, log, sing } = setup();
  hum.start();
  await tick();
  sing(4);
  hum.enough();
  await tick();
  assert.equal(log.finds, 0);
  const got: string[] = [];
  void hum.pick(0, (t) => got.push(t.id));
  void hum.pick(0, (t) => got.push(t.id));
  await tick();
  await hum.pick(0, (t) => got.push(t.id));
  assert.deepEqual([got.length, log.finds], [2, 1]);

  const none = setup({ find: async () => ({ text: "Used up" }) });
  none.hum.start();
  await tick();
  none.sing(4);
  none.hum.enough();
  await tick();
  await none.hum.pick(0, () => assert.fail());
  assert.deepEqual(none.log.said, ["Used up"]);
  assert.deepEqual(none.hum.get(), { at: "found", songs: [SONG], picking: -1 });
});

test("the server's songs are checked again", () => {
  assert.equal(readSongs(null), null);
  assert.equal(readSongs({ songs: "x" }), null);
  assert.deepEqual(readSongs({ songs: [null, { title: 5 }, { title: "A", match: "x", video: "no", extra: 1 }, { ...SONG, video: "abcdefghi_1" }] }), [
    { title: "A", artist: "", match: "maybe" },
    { ...SONG, video: "abcdefghi_1" },
  ]);
  assert.ok(queryOf({ ...SONG, title: "x".repeat(300) }).length <= 100);
});

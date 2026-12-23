import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { PLAIN, embedQuery, playerVars, resumeAt, startFor, watchUrl } from "./look.ts";

const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;
const CUED = 5;
const UNSTARTED = -1;
const ENDED = 0;

test("the player hides YouTube's controls unless asked, and forces captions only when asked", () => {
  assert.deepEqual(playerVars(PLAIN, "https://x.test"), { playsinline: 1, rel: 0, controls: 0, origin: "https://x.test" });
  assert.deepEqual(playerVars({ captions: true, controls: true }, "o"), {
    playsinline: 1,
    rel: 0,
    controls: 1,
    cc_load_policy: 1,
    origin: "o",
  });
  assert.equal(embedQuery(PLAIN), "?controls=0&cc=0");
  assert.equal(embedQuery({ captions: true, controls: true }), "?controls=1&cc=1");
});

test("a rebuild picks the song up at the same second, playing or paused", () => {
  assert.deepEqual(resumeAt("abc", PLAYING, 42.5, null), { id: "abc", at: 42.5, play: true });
  assert.deepEqual(resumeAt("abc", PAUSED, 42.5, null), { id: "abc", at: 42.5, play: false });
  // A song that is still loading was asked to play.
  assert.deepEqual(resumeAt("abc", BUFFERING, 0, null), { id: "abc", at: 0, play: true });
  assert.deepEqual(resumeAt("abc", UNSTARTED, 0, null), { id: "abc", at: 0, play: true });
  assert.equal(resumeAt("abc", ENDED, 200, null)?.play, false);
  assert.equal(resumeAt(null, PLAYING, 10, null), null);
  assert.equal(resumeAt("abc", PLAYING, Number.NaN, null)?.at, 0);
  assert.equal(resumeAt("abc", PLAYING, -3, null)?.at, 0);
});

test("quick presses keep the first press's second", () => {
  const first = resumeAt("abc", PLAYING, 61, null);
  // The player is still being made: there is no state or time to read.
  assert.equal(resumeAt("abc", null, 0, first), first);
  // A song picked meanwhile is not resumed at the old song's second.
  assert.equal(resumeAt("other", null, 0, first), null);
  // A paused rebuild cues the song, and a cued player may report 0 until it plays.
  const paused = resumeAt("abc", PAUSED, 61, null);
  assert.equal(resumeAt("abc", CUED, 0, paused), paused);
  // The new player is loading the song at 61 s but still reports 0.
  assert.equal(resumeAt("abc", BUFFERING, 0, first), first);
  assert.equal(resumeAt("abc", UNSTARTED, 0, first), first);
  // Once it plays or is paused, its own time is right again.
  assert.deepEqual(resumeAt("abc", PLAYING, 70, first), { id: "abc", at: 70, play: true });
  assert.deepEqual(resumeAt("abc", PAUSED, 70, first), { id: "abc", at: 70, play: false });
});

test("a new player loads or cues the song with its second", () => {
  assert.deepEqual(startFor("abc", null), { how: "load", arg: "abc" });
  assert.deepEqual(startFor("abc", { id: "abc", at: 61, play: true }), {
    how: "load",
    arg: { videoId: "abc", startSeconds: 61 },
  });
  assert.deepEqual(startFor("abc", { id: "abc", at: 61, play: false }), {
    how: "cue",
    arg: { videoId: "abc", startSeconds: 61 },
  });
  assert.deepEqual(startFor("new", { id: "abc", at: 61, play: false }), { how: "load", arg: "new" });
});

test("Share links only real video ids", () => {
  assert.equal(watchUrl("dQw4w9WgXcQ"), "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.equal(watchUrl("a-b_c1234567"), null);
  assert.equal(watchUrl("short"), null);
  assert.equal(watchUrl("javascript:x"), null);
});

/**
 * Runs embed.html's own script with a stand-in YouTube player.
 * @param search - the page's query string
 * @returns the playerVars it built, the calls the player got, what it told the app, and a way to send it messages
 */
function embed(search: string) {
  const html = readFileSync("public/embed.html", "utf8");
  const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  const calls: [string, unknown[]][] = [];
  const told: Record<string, unknown>[] = [];
  const parent = { postMessage: (msg: Record<string, unknown>) => told.push(msg) };
  const listeners: ((ev: unknown) => void)[] = [];
  let vars: Record<string, unknown> = {};
  let events: { onReady(): void } = { onReady() {} };
  const fake = new Proxy(
    { getPlayerState: () => 1, getCurrentTime: () => 3, getDuration: () => 9, getVolume: () => 50 },
    {
      get: (t, name: string) =>
        name in t ? t[name as keyof typeof t] : (...args: unknown[]) => void calls.push([name, args]),
    },
  );
  const win: Record<string, unknown> = {
    location: { search, origin: "https://site.test" },
    URLSearchParams,
    parent,
    setInterval: () => 0,
    addEventListener: (_: string, fn: (ev: unknown) => void) => listeners.push(fn),
    YT: {
      Player: function (_: string, opts: { playerVars: Record<string, unknown>; events: typeof events }) {
        vars = opts.playerVars;
        events = opts.events;
        return fake;
      },
    },
  };
  vm.runInNewContext(code, Object.assign(win, { window: win }));
  (win.onYouTubeIframeAPIReady as () => void)();
  events.onReady();
  const send = (data: unknown, source: unknown = parent) => listeners.forEach((fn) => fn({ source, data }));
  return { vars, calls, told, send };
}

test("embed.html with no options behaves as before: YouTube's controls, no forced captions", () => {
  for (const search of ["", "?controls=yes&cc=2", "?controls=<b>&cc=1;"]) {
    const { vars } = embed(search);
    assert.equal(vars.controls, 1, search);
    assert.equal("cc_load_policy" in vars, false, search);
    assert.equal(vars.rel, 0);
  }
  const { vars } = embed("?controls=0&cc=1&autoplay=1&list=x");
  assert.equal(vars.controls, 0);
  assert.equal(vars.cc_load_policy, 1);
  assert.equal("autoplay" in vars || "list" in vars, false);
});

test("embed.html says it takes options, and still takes the calls older apps send", () => {
  const { told, calls, send } = embed("");
  assert.equal(told[0]?.type, "ready");
  assert.equal(told[0]?.v, 2);
  send({ name: "loadVideoById", args: ["dQw4w9WgXcQ"] });
  send({ name: "playVideo", args: [] });
  send({ name: "pauseVideo", args: [] });
  send({ name: "seekTo", args: [12, true] });
  send({ name: "setVolume", args: [80] });
  send({ name: "cueVideoById", args: [{ videoId: "dQw4w9WgXcQ", startSeconds: 61 }] });
  assert.deepEqual(
    calls.map(([name]) => name),
    ["loadVideoById", "playVideo", "pauseVideo", "seekTo", "setVolume", "cueVideoById"],
  );
});

test("embed.html drops other senders, other calls and odd arguments", () => {
  const { calls, send } = embed("");
  send({ name: "loadVideoById", args: ["dQw4w9WgXcQ"] }, {});
  send({ name: "destroy", args: [] });
  send({ name: "constructor", args: [] });
  send({ name: "loadVideoById", args: ["not an id"] });
  send({ name: "loadVideoById", args: [{ videoId: "dQw4w9WgXcQ", endSeconds: 3 }] });
  send({ name: "loadVideoById", args: [{ videoId: { videoId: "dQw4w9WgXcQ" } }] });
  send({ name: "cueVideoById", args: [{ videoId: "dQw4w9WgXcQ", startSeconds: -1 }] });
  send({ name: "seekTo", args: ["12", true] });
  send({ name: "setVolume", args: [101] });
  send({ name: "playVideo" });
  send({ name: "playVideo", args: [1] });
  send(null);
  assert.deepEqual(calls, []);
});

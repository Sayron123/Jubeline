import test from "node:test";
import assert from "node:assert/strict";
import { decide, isSounding, type Happened, type Now } from "./away.ts";

const UNSTARTED = -1;
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;
const CUED = 5;

const at = (now: Partial<Now>): Now => ({ hidden: false, small: false, sounding: false, held: false, ...now });

/** Runs events one after another, as the hook does, and returns each step. */
function run(start: Partial<Now>, events: [Happened, Partial<Now>][]) {
  let now = at(start);
  return events.map(([what, change]) => {
    now = { ...now, ...change };
    const r = decide(what, now);
    now = { ...now, held: r.held };
    return r.step;
  });
}

test("rule 1: the Minimize button turns a playing full player into the mini player", () => {
  assert.deepEqual(decide("minimize", at({ sounding: true })), { step: "mini", held: false });
});

test("rule 2: the full player minimized by Windows while playing comes back as the mini player", () => {
  assert.deepEqual(decide("hidden", at({ hidden: true, sounding: true })), { step: "mini", held: false });
});

test("rule 3: the mini player minimized while playing pauses, and goes on when it comes back", () => {
  assert.deepEqual(decide("hidden", at({ hidden: true, small: true, sounding: true })), { step: "pause", held: true });
  assert.deepEqual(decide("shown", at({ small: true, held: true })), { step: "resume", held: false });
});

test("rule 3: a song the user paused stays paused when the window comes back", () => {
  assert.deepEqual(decide("hidden", at({ hidden: true, small: true })), { step: "none", held: false });
  assert.deepEqual(decide("shown", at({ small: true })), { step: "none", held: false });
});

test("rule 3: a song that keeps loading after the pause is paused again, not shown", () => {
  assert.deepEqual(decide("sound", at({ hidden: true, small: true, sounding: true, held: true })), {
    step: "pause",
    held: true,
  });
});

test("rule 4: music started while minimized puts the mini player on screen", () => {
  // The mini player was minimized, paused by the user.
  assert.deepEqual(decide("play", at({ hidden: true, small: true })), { step: "mini", held: false });
  // The full player was minimized with nothing playing: it comes back as the mini player too.
  assert.deepEqual(decide("play", at({ hidden: true })), { step: "mini", held: false });
  // Any other way the player starts while minimized, such as a rebuild that loads the song again.
  assert.deepEqual(decide("sound", at({ hidden: true, sounding: true })), { step: "mini", held: false });
  assert.deepEqual(decide("sound", at({ hidden: true, small: true, sounding: true })), { step: "mini", held: false });
});

test("rule 4: pressing play after this rule paused the song shows it and drops the pause note", () => {
  assert.deepEqual(decide("play", at({ hidden: true, small: true, held: true })), { step: "mini", held: false });
  // So coming back does not play it a second time.
  assert.deepEqual(decide("shown", at({ small: true, sounding: true })), { step: "none", held: false });
});

test("rule 5: with nothing playing, minimizing works as before", () => {
  assert.deepEqual(decide("minimize", at({})), { step: "minimize", held: false });
  assert.deepEqual(decide("hidden", at({ hidden: true })), { step: "none", held: false });
  assert.deepEqual(decide("shown", at({})), { step: "none", held: false });
});

test("the mini player's own minimize, if asked for, is a plain minimize and rule 3 pauses after", () => {
  assert.deepEqual(decide("minimize", at({ small: true, sounding: true })), { step: "minimize", held: false });
});

test("music that starts while the window is on screen changes nothing", () => {
  assert.deepEqual(decide("play", at({})), { step: "none", held: false });
  assert.deepEqual(decide("sound", at({ sounding: true })), { step: "none", held: false });
  assert.deepEqual(decide("play", at({ small: true })), { step: "none", held: false });
});

test("a whole run: taskbar click, the mini player minimized and back, then minimized and played by a key", () => {
  const steps = run({ sounding: true }, [
    ["hidden", { hidden: true }], // taskbar click on the full player
    ["shown", { hidden: false, small: true }], // Rust brought it back as the mini player
    ["hidden", { hidden: true }], // taskbar click on the mini player
    ["shown", { hidden: false, sounding: false }], // clicked again: the pause is given back
    ["hidden", { hidden: true, sounding: true }],
    ["play", {}], // a media key while minimized and paused by the rule
    ["shown", { hidden: false }],
  ]);
  assert.deepEqual(steps, ["mini", "none", "pause", "resume", "pause", "mini", "none"]);
});

test("playing includes loading and the move between two songs", () => {
  assert.equal(isSounding(PLAYING, false), true);
  assert.equal(isSounding(BUFFERING, false), true);
  // Asked to play: the player is still being made, or is loading the next song in the queue.
  assert.equal(isSounding(null, true), true);
  assert.equal(isSounding(UNSTARTED, true), true);
  assert.equal(isSounding(ENDED, true), true);
  // Not playing.
  assert.equal(isSounding(PAUSED, false), false);
  assert.equal(isSounding(CUED, false), false);
  assert.equal(isSounding(ENDED, false), false);
  assert.equal(isSounding(UNSTARTED, false), false);
  assert.equal(isSounding(null, false), false);
});

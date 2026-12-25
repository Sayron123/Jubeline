import test from "node:test";
import assert from "node:assert/strict";
import { decide, type Happened } from "./tab.ts";

const ALL: Happened[] = ["hidden", "shown", "sound", "play"];

test("hiding the tab pauses the song, and showing it goes on", () => {
  const away = decide("hidden", { hidden: true, sounding: true, held: false });
  assert.deepEqual(away, { step: "pause", held: true });
  assert.deepEqual(decide("shown", { hidden: false, sounding: false, held: away.held }), { step: "resume", held: false });
});

test("a song the person paused stays paused", () => {
  const away = decide("hidden", { hidden: true, sounding: false, held: false });
  assert.deepEqual(away, { step: "none", held: false });
  assert.deepEqual(decide("shown", { hidden: false, sounding: false, held: away.held }), { step: "none", held: false });
});

test("nothing ever plays in a hidden tab", () => {
  for (const what of ALL)
    for (const held of [true, false]) {
      const { step } = decide(what, { hidden: true, sounding: true, held });
      assert.ok(step === "pause" || step === "wait", `${what}, held ${held}`);
    }
});

test("a song asked for in a hidden tab waits until the tab is shown", () => {
  const asked = decide("play", { hidden: true, sounding: false, held: false });
  assert.deepEqual(asked, { step: "wait", held: true });
  assert.deepEqual(decide("sound", { hidden: true, sounding: false, held: true }), { step: "none", held: true });
  assert.equal(decide("shown", { hidden: false, sounding: false, held: true }).step, "resume");
});

test("while the tab is in view the rule does nothing", () => {
  for (const what of ALL)
    for (const sounding of [true, false])
      assert.deepEqual(decide(what, { hidden: false, sounding, held: false }), { step: "none", held: false }, what);
});

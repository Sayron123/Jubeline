import test from "node:test";
import assert from "node:assert/strict";
import { makeTuck, STEP } from "./tuck.ts";

/** A finger that goes through these heights. Returns whether the bar is hidden after each one. */
function swipe(bar: ReturnType<typeof makeTuck>, heights: number[], x = 100) {
  bar.start(x, heights[0]);
  const low = heights.slice(1).map((y) => {
    bar.move(x, y);
    return bar.isLow();
  });
  bar.end();
  return low;
}
const steps = (from: number, to: number, by: number) =>
  Array.from({ length: Math.abs(to - from) / by + 1 }, (_, i) => from + Math.sign(to - from) * by * i);

function hidden() {
  const bar = makeTuck();
  swipe(bar, [500, 400]);
  assert.equal(bar.isLow(), true);
  return bar;
}

test("a slow finger up hides the bar once, and a slow finger down brings it back", () => {
  const bar = makeTuck();
  const up = swipe(bar, steps(500, 460, 1));
  assert.equal(up.indexOf(true), STEP - 1);
  assert.ok(up.slice(STEP - 1).every(Boolean));
  const down = swipe(bar, steps(460, 500, 1));
  assert.equal(down.indexOf(false), STEP - 1);
  assert.ok(down.slice(STEP - 1).every((low) => !low));
});

test("a fast swipe needs one movement only", () => {
  const bar = makeTuck();
  assert.deepEqual(swipe(bar, [600, 300]), [true]);
  assert.deepEqual(swipe(bar, [300, 600]), [false]);
});

test("a tap and a shaking finger do nothing, whether the bar shows or not", () => {
  const shaking = [500, 493, 505, 495, 507, 494, 506, 495];
  assert.ok(swipe(makeTuck(), shaking).every((low) => !low));
  assert.ok(swipe(hidden(), shaking).every(Boolean));
});

test("two short swipes don't add up", () => {
  const bar = makeTuck();
  swipe(bar, [500, 490]);
  swipe(bar, [500, 490]);
  assert.equal(bar.isLow(), false);
});

test("one finger can change direction as often as it likes", () => {
  const bar = makeTuck();
  const turns = Array.from({ length: 11 }, (_, i) => (i % 2 ? 440 : 500));
  assert.deepEqual(swipe(bar, turns), Array.from({ length: 10 }, (_, i) => i % 2 === 0));
});

test("the way back counts from where the finger turned", () => {
  const bar = makeTuck();
  assert.deepEqual(swipe(bar, [500, 300, 300 + STEP - 1, 300 + STEP]), [true, true, false]);
});

test("a sideways swipe does nothing, even if it bends later", () => {
  const bar = makeTuck();
  bar.start(300, 500);
  assert.equal(bar.move(280, 495), false);
  assert.equal(bar.move(200, 300), false);
  assert.equal(bar.isLow(), false);
  // The next finger counts again.
  assert.deepEqual(swipe(bar, [500, 400]), [true]);
});

test("without a finger nothing moves the bar, so the bounce at the end of a list can't", () => {
  const bar = hidden();
  assert.equal(bar.move(100, 900), false);
  for (const top of [2000, 2012, 2006, 2000]) assert.equal(bar.scrolled({}, top), false);
  assert.equal(bar.isLow(), true);
});

test("the very top of a list brings the bar back", () => {
  const list = {};
  const bar = hidden();
  assert.equal(bar.scrolled(list, 1), false);
  assert.equal(bar.scrolled(list, 0), true);
  assert.equal(bar.scrolled(list, -8), false); // it bounces there too
  assert.equal(bar.isLow(), false);
});

test("a list that has not left its top yet does not bring the bar back", () => {
  const [list, chips] = [{}, {}];
  const bar = hidden();
  assert.equal(bar.scrolled(list, 0), false);
  assert.equal(bar.scrolled(list, 40), false);
  assert.equal(bar.scrolled(chips, 0), false); // another part, scrolled sideways
  assert.equal(bar.isLow(), true);
  assert.equal(bar.scrolled(list, 0), true);
});

test("a new page or song brings the bar back, also in the middle of a swipe", () => {
  const bar = makeTuck();
  bar.start(100, 500);
  assert.equal(bar.move(100, 450), true);
  assert.equal(bar.show(), true);
  assert.equal(bar.show(), false);
  assert.equal(bar.move(100, 450 - STEP + 1), false);
  assert.equal(bar.move(100, 450 - STEP), true);
});

test("a mouse wheel follows the same rule", () => {
  const bar = makeTuck();
  assert.equal(bar.wheel(0, 10), false);
  assert.equal(bar.wheel(60, 20), false); // sideways
  assert.equal(bar.wheel(0, 10), true);
  assert.equal(bar.wheel(0, 100), false);
  assert.equal(bar.wheel(0, -100), true);
});

import test from "node:test";
import assert from "node:assert/strict";
import { makeSwipe } from "./swipe.ts";

function swipe(dx: number, dy: number, ms: number) {
  const s = makeSwipe();
  s.start(1, 100, 400, 0);
  s.move(1, 100 + dx / 2, 400 + dy / 2);
  s.move(1, 100 + dx, 400 + dy);
  return s.end(1, 400 + dy, ms);
}

test("up is the next song and down the one before", () => {
  assert.equal(swipe(0, -90, 600), "next");
  assert.equal(swipe(0, 90, 600), "prev");
});

test("a quick flick can be short, a slow movement can't", () => {
  assert.equal(swipe(0, -30, 50), "next");
  assert.equal(swipe(0, -30, 500), null);
});

test("a tap and a sideways swipe change nothing", () => {
  assert.equal(swipe(2, -5, 5), null);
  assert.equal(swipe(120, -70, 200), null);
});

test("the card follows the finger only once it is a swipe", () => {
  const s = makeSwipe();
  s.start(1, 0, 0, 0);
  assert.equal(s.move(1, 0, 5), null);
  assert.equal(s.move(1, 0, -20), -20);
  assert.equal(s.move(1, 60, -20), -20, "it stays a swipe");
  assert.equal(s.move(2, 0, -50), null, "another finger");
});

test("a second finger or a lost one ends the swipe", () => {
  const s = makeSwipe();
  s.start(1, 0, 0, 0);
  s.move(1, 0, -100);
  s.start(2, 50, 0, 10);
  assert.equal(s.end(1, -100, 100), null);
  s.start(1, 0, 0, 0);
  s.move(1, 0, -100);
  s.cancel();
  assert.equal(s.end(1, -100, 100), null);
});

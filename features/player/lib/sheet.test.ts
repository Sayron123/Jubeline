import test from "node:test";
import assert from "node:assert/strict";
import { dropFor, FLICK, MIN_DROP, settle, speedOf } from "./sheet.ts";

const upright = { width: 390, height: 780 };

test("an upright phone gets two positions when enough more would show", () => {
  assert.equal(dropFor(250.4, upright), 250);
  assert.equal(dropFor(MIN_DROP, upright), MIN_DROP);
  assert.equal(dropFor(MIN_DROP - 1, upright), 0);
  assert.equal(dropFor(-40, upright), 0);
});

test("a phone held sideways keeps the plain page", () => {
  assert.equal(dropFor(250, { width: 844, height: 390 }), 0);
  assert.equal(dropFor(250, { width: 480, height: 500 }), 0);
});

test("a slow finger must take the sheet a third of the way", () => {
  const slow = { drop: 300, speed: 0 };
  assert.equal(settle({ ...slow, offset: 199, wasUp: false }), true); // pulled up 101
  assert.equal(settle({ ...slow, offset: 201, wasUp: false }), false);
  assert.equal(settle({ ...slow, offset: 101, wasUp: true }), false); // pushed down 101
  assert.equal(settle({ ...slow, offset: 99, wasUp: true }), true);
});

test("a flick goes its own way, however short", () => {
  assert.equal(settle({ offset: 290, drop: 300, speed: -FLICK, wasUp: false }), true);
  assert.equal(settle({ offset: 10, drop: 300, speed: FLICK, wasUp: true }), false);
  // Pulled far up, then flicked back down.
  assert.equal(settle({ offset: 20, drop: 300, speed: 1, wasUp: false }), false);
});

test("the speed comes from the last moments only", () => {
  const moving = [
    { y: 500, at: 0 },
    { y: 450, at: 50 },
    { y: 400, at: 100 },
  ];
  assert.equal(speedOf(moving, 100), -1);
  assert.equal(speedOf(moving, 400), 0); // the finger rested before letting go
  assert.equal(speedOf([{ y: 500, at: 0 }], 0), 0);
});

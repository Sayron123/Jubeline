import test from "node:test";
import assert from "node:assert/strict";
import { makeClock } from "./clock.ts";

test("the clock tells its listeners only when something changed", () => {
  const clock = makeClock();
  let told = 0;
  const leave = clock.subscribe(() => told++);
  clock.set({ time: 3 });
  const before = clock.get();
  clock.set({ time: 3, duration: 0 });
  assert.equal(told, 1);
  assert.equal(clock.get(), before, "the same object, or React would render without end");
  clock.set({ duration: 90 });
  assert.deepEqual(clock.get(), { time: 3, duration: 90 });
  leave();
  clock.set({ time: 4 });
  assert.equal(told, 2);
});

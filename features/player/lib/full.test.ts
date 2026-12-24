import test from "node:test";
import assert from "node:assert/strict";
import { makeFull } from "./full.ts";

/** A browser that takes a moment for each change, and counts them. */
function browser({ refuse = false } = {}) {
  let depth = 0;
  let changing = 0;
  const log: string[] = [];
  const change = (name: string, by: number) => async () => {
    assert.equal(changing++, 0, "two changes at the same time");
    await new Promise((done) => setTimeout(done, 1));
    changing--;
    log.push(name);
    if (refuse && by > 0) throw new TypeError("refused");
    depth = Math.max(0, depth + by);
  };
  return {
    log,
    /** Something other than our buttons: YouTube's own button (+1), Escape or Back (-1). */
    byItself: (by: number) => void (depth += by),
    host: { on: () => depth > 0, enter: change("enter", 1), leave: change("leave", -1) },
  };
}

test("a press turns it on, the next one off", async () => {
  const b = browser();
  const full = makeFull(b.host);
  await full.toggle();
  assert.equal(b.host.on(), true);
  await full.toggle();
  assert.equal(b.host.on(), false);
  assert.deepEqual(b.log, ["enter", "leave"]);
});

test("quick presses never overlap, and the last one decides", async () => {
  for (const presses of [9, 10]) {
    const b = browser();
    const full = makeFull(b.host);
    await Promise.all(Array.from({ length: presses }, () => full.toggle()));
    assert.equal(b.host.on(), presses % 2 === 1, presses + " presses");
    assert.ok(b.log.length <= 2);
  }
});

test("after Escape, the next press turns it on again", async () => {
  const b = browser();
  const full = makeFull(b.host);
  await full.toggle();
  b.byItself(-1);
  await full.toggle();
  assert.equal(b.host.on(), true);
});

test("a refusal is not tried again until the next press", async () => {
  const b = browser({ refuse: true });
  const full = makeFull(b.host);
  await full.toggle();
  assert.deepEqual(b.log, ["enter"]);
  assert.equal(b.host.on(), false);
  await full.toggle();
  assert.deepEqual(b.log, ["enter", "enter"]);
});

test("leaving also ends YouTube's own full screen, alone or on top of ours", async () => {
  const b = browser();
  const full = makeFull(b.host);
  b.byItself(1);
  await full.toggle();
  assert.equal(b.host.on(), false);
  await full.toggle();
  b.byItself(1);
  await full.leave();
  assert.equal(b.host.on(), false);
});

test("leaving does nothing when it is off", async () => {
  const b = browser();
  await makeFull(b.host).leave();
  assert.deepEqual(b.log, []);
});

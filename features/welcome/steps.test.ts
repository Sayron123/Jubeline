import { test } from "node:test";
import assert from "node:assert/strict";
import { KEY, makeSteps, stepFor, type Step, type Who } from "./steps.ts";

function memory(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

test("somebody who agreed before has no step", () => {
  assert.equal(makeSteps(() => memory()).get(), null);
  assert.equal(makeSteps(() => memory({ [KEY]: "polka" })).get(), null);
});

test("a reload goes on at the same step, and the end leaves nothing behind", () => {
  const store = memory();
  const steps = makeSteps(() => store);
  let told = 0;
  const stop = steps.subscribe(() => told++);
  steps.go("kinds");
  steps.go("sign-in");
  assert.deepEqual([steps.get(), makeSteps(() => store).get(), told], ["sign-in", "sign-in", 2]);
  steps.go(null);
  stop();
  assert.deepEqual([steps.get(), store.getItem(KEY)], [null, null]);
});

test("with blocked or full storage the steps still go on and end", () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  const full = { ...memory(), setItem: blocked };
  for (const store of [blocked, () => full]) {
    const steps = makeSteps(store);
    const seen = (["kinds", "sign-in", null] as const).map((s) => (steps.go(s), steps.get()));
    assert.deepEqual(seen, ["kinds", "sign-in", null]);
  }
});

test("sign-in shows only to somebody who can and has not", () => {
  const guest: Who = { signedIn: false, configured: true, recovering: false };
  const show = (saved: Step | null, more: Partial<Who> = {}) => stepFor(saved, { ...guest, ...more });
  assert.deepEqual([show("kinds"), show("sign-in"), show(null)], ["kinds", "sign-in", null]);
  assert.equal(show("sign-in", { signedIn: true }), null);
  assert.equal(show("sign-in", { configured: false }), null);
  assert.equal(show("kinds", { signedIn: true }), "kinds");
  assert.deepEqual([show("kinds", { recovering: true }), show("sign-in", { recovering: true })], [null, null]);
});

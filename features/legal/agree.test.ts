import test from "node:test";
import assert from "node:assert/strict";
import { KEY, VERSION, makeAgreed } from "./agree.ts";

function memory(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

test("nobody has agreed before they press the button", () => {
  assert.equal(makeAgreed(() => memory()).get(), false);
});

test("agreeing tells the page and is remembered on the next visit", () => {
  const store = memory();
  const agreed = makeAgreed(() => store);
  let told = 0;
  const stop = agreed.subscribe(() => told++);
  agreed.agree();
  assert.deepEqual([agreed.get(), told], [true, 1]);
  assert.equal(makeAgreed(() => store).get(), true);
  stop();
  agreed.agree();
  assert.equal(told, 1);
});

test("a newer policy asks again", () => {
  assert.equal(makeAgreed(() => memory({ [KEY]: VERSION + "-old" })).get(), false);
});

test("only somebody who never agreed is new", () => {
  const agreed = makeAgreed(() => memory());
  assert.equal(agreed.isNew(), true);
  agreed.agree();
  assert.equal(agreed.isNew(), false);
  assert.equal(makeAgreed(() => memory({ [KEY]: VERSION + "-old" })).isNew(), false);
});

test("with blocked storage the answer counts until the page is closed", () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  const agreed = makeAgreed(blocked);
  assert.equal(agreed.get(), false);
  agreed.agree();
  assert.equal(agreed.get(), true);
  assert.equal(makeAgreed(blocked).get(), false);
});

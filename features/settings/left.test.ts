import test from "node:test";
import assert from "node:assert/strict";
import { leftText, readLeft } from "./left.ts";

const winter = new Date("2026-12-28T12:00:00Z");

test("a member sees the number and when it starts again", () => {
  const { value, hint } = leftText({ left: 7, of: 10, everyone: false, signedIn: null }, winter);
  assert.equal(value, "7 of 10");
  assert.match(hint, /^They start again at \d/);
  assert.doesNotMatch(hint, /Pacific|Sign in/);
});

test("a guest hears what an account gives, but not on a day when it would not help", () => {
  assert.match(leftText({ left: 5, of: 5, everyone: false, signedIn: 10 }, winter).hint, /Sign in for up to 10 a day\.$/);
  const short = leftText({ left: 2, of: 5, everyone: true, signedIn: 10 }, winter);
  assert.equal(short.value, "2 of 5");
  assert.match(short.hint, /^Everybody shares/);
  assert.doesNotMatch(short.hint, /Sign in/);
});

test("only a proper answer is shown", () => {
  for (const bad of [null, undefined, "x", {}, { left: -1 }, { left: "7" }, { error: "forbidden" }]) assert.equal(readLeft(bad), null);
  assert.deepEqual(readLeft({ left: 90, of: null, everyone: true }), { left: 90, of: null, everyone: true, signedIn: null });
  assert.equal(leftText(readLeft({ left: 90, everyone: true })!, winter).value, "90");
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VIDEO_MIN } from "./phone.ts";
import { KEY, makeChoice, offersSmall } from "./size.ts";

const storage = (saved: Record<string, string> = {}) => ({
  getItem: (key: string) => saved[key] ?? null,
  setItem: (key: string, value: string) => void (saved[key] = value),
});

test("the button is there only with a video, and not in the desktop mini player", () => {
  assert.equal(offersSmall({ video: true, mini: false }), true);
  assert.equal(offersSmall({ video: false, mini: false }), false);
  assert.equal(offersSmall({ video: true, mini: true }), false);
});

test("the choice is kept, and read again after a reload", () => {
  const saved: Record<string, string> = {};
  const first = makeChoice(() => storage(saved));
  let told = 0;
  const stop = first.subscribe(() => told++);
  assert.equal(first.isSmall(), false);
  first.toggle();
  assert.equal(first.isSmall(), true);
  assert.equal(makeChoice(() => storage(saved)).isSmall(), true);
  first.toggle();
  assert.equal(makeChoice(() => storage(saved)).isSmall(), false);
  assert.equal(told, 2);
  stop();
  first.toggle();
  assert.equal(told, 2);
});

test("anything unknown in storage means the normal size", () => {
  for (const value of ["", "1", "true", "Small", "{}"]) assert.equal(makeChoice(() => storage({ [KEY]: value })).isSmall(), false, value);
});

test("without storage the size is normal, and the button still works", () => {
  const choice = makeChoice(() => {
    throw new Error("blocked");
  });
  assert.equal(choice.isSmall(), false);
  choice.toggle();
  assert.equal(choice.isSmall(), true);
});

test("the small video is exactly YouTube's smallest player", () => {
  const css = readFileSync(new URL("../../../styles/size.css", import.meta.url), "utf8");
  assert.match(css, new RegExp(`--little: ${VIDEO_MIN}px;`));
});

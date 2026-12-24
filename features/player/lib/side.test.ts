import test from "node:test";
import assert from "node:assert/strict";
import { arrange, KEY, makeSide } from "./side.ts";

const at = (width: number, height = 800, choice: boolean | null = null) => arrange({ width, height }, choice);

test("without a choice the width decides, as it always did", () => {
  assert.equal(at(1099).open, false);
  assert.equal(at(1100).open, true);
  assert.equal(at(1920).open, true);
});

test("a choice holds at every width", () => {
  for (const width of [750, 899, 1024, 1099, 1100, 1920]) {
    assert.equal(at(width, 800, true).open, true);
    assert.equal(at(width, 800, false).open, false);
  }
});

test("the video goes above the page below 900px, and earlier beside an open sidebar", () => {
  assert.equal(at(899).stacked, true);
  assert.equal(at(900).stacked, false);
  assert.equal(at(959, 800, true).stacked, true);
  assert.equal(at(960, 800, true).stacked, false);
});

test("a short window keeps the page beside the video while that is usable", () => {
  assert.equal(at(750, 599).stacked, false);
  assert.equal(at(750, 599, true).stacked, true);
  assert.equal(at(868, 599, true).stacked, false);
});

test("what is beside the sidebar always has room for YouTube's smallest player and a page", () => {
  for (let width = 750; width <= 2000; width++)
    for (const height of [400, 599, 600, 1000])
      for (const choice of [true, false, null]) {
        const { open, stacked } = at(width, height, choice);
        if (stacked) continue;
        const side = !open ? 56 : width < 1100 ? 184 : 212; // --side in styles/web.css
        const page = width - 4 * 12 - side - 356;
        assert.ok(page >= 280, `${width}x${height} ${choice}: ${page}px for the page`);
      }
});

const storage = (saved: Record<string, string> = {}) => ({
  getItem: (key: string) => saved[key] ?? null,
  setItem: (key: string, value: string) => void (saved[key] = value),
});

test("the choice is kept, and read again after a reload", () => {
  const saved: Record<string, string> = {};
  const side = makeSide(() => storage(saved));
  assert.equal(side.get(), null);
  side.set(true);
  assert.equal(side.get(), true);
  assert.equal(makeSide(() => storage(saved)).get(), true);
  side.set(false);
  assert.equal(makeSide(() => storage(saved)).get(), false);
});

test("anything unknown in storage counts as no choice", () => {
  for (const value of ["", "true", "Open", "{}"]) assert.equal(makeSide(() => storage({ [KEY]: value })).get(), null, value);
});

test("without storage the button still works", () => {
  const side = makeSide(() => {
    throw new Error("blocked");
  });
  assert.equal(side.get(), null);
  side.set(true);
  assert.equal(side.get(), true);
});

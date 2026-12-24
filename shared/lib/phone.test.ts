import test from "node:test";
import assert from "node:assert/strict";
import { isLite, isPhoneLayout, type Screen } from "./phone.ts";

const pc: Screen = { narrow: false, desktop: false, handheld: false, side: 1080 };
const cases: [string, Partial<Screen>, { layout: boolean; lite: boolean }][] = [
  ["a PC", {}, { layout: false, lite: false }],
  ["a narrow window on a PC", { narrow: true }, { layout: true, lite: true }],
  ["a phone", { narrow: true, handheld: true, side: 360 }, { layout: true, lite: true }],
  ["a phone held sideways", { handheld: true, side: 412 }, { layout: true, lite: true }],
  ["a tablet", { handheld: true, side: 800 }, { layout: false, lite: true }],
  ["the desktop app", { desktop: true }, { layout: false, lite: false }],
  ["the desktop app's small window", { desktop: true, narrow: true }, { layout: false, lite: false }],
];

for (const [name, change, want] of cases)
  test(name, () => {
    const screen = { ...pc, ...change };
    assert.deepEqual({ layout: isPhoneLayout(screen), lite: isLite(screen) }, want);
  });

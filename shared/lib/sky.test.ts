import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FOLLOW_ACCENT, PRESETS, START, look, luminance, rgb, tone } from "./sky.ts";

const css = readFileSync(new URL("../../styles/tokens.css", import.meta.url), "utf8");
const [dark, light] = css.split('[data-theme="light"]');
const token = (block: string, name: string) => rgb(block.match(new RegExp(`--${name}: (#[\\da-f]{6})`))![1]);

function contrast(a: number[], b: number[]) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const awkward = [
  { name: "yellow to white", top: "#ffff00", bottom: "#ffffff" },
  { name: "black to black", top: "#000000", bottom: "#000000" },
  { name: "red to cyan", top: "#ff0000", bottom: "#00ffff" },
  { name: "green to magenta", top: "#00ff00", bottom: "#ff00ff" },
];

for (const theme of ["dark", "light"] as const) {
  test(`text stays readable on every background in the ${theme} theme`, () => {
    for (const pair of [...PRESETS, ...awkward]) {
      const { top, bottom } = tone(pair, 100, theme === "light");
      const drawn = look(pair, 100, theme === "light", FOLLOW_ACCENT);
      // The background blends between the two colors, so check the blends too.
      for (let step = 0; step <= 10; step++) {
        const spot = rgb(top).map((v, i) => v + ((rgb(bottom)[i] - v) * step) / 10);
        for (const name of ["text", "muted"]) {
          const ratio = contrast(rgb(drawn["--" + name]), spot);
          assert.ok(ratio >= 4.5, `${pair.name} at ${step}: --${name} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
  });
}

test("colors that already suit the theme are drawn as picked", () => {
  assert.deepEqual(tone({ top: "#000000", bottom: "#303030" }, 100, false), { top: "#000000", bottom: "#303030", fit: 1 });
  assert.deepEqual(tone({ top: "#ffffff", bottom: "#dddddd" }, 100, true), { top: "#ffffff", bottom: "#dddddd", fit: 1 });
});

test("strength fades toward the theme, and the two colors stay different", () => {
  assert.equal(tone({ top: "#303030", bottom: "#000000" }, 50, false).top, "#181818");
  for (const pair of PRESETS)
    for (const isLight of [true, false]) {
      const { top, bottom } = tone(pair, 20, isLight);
      assert.notEqual(top, bottom, pair.name);
    }
});

test("the first paint in tokens.css matches the default settings", () => {
  for (const [block, isLight] of [[dark, false], [light, true]] as const) {
    const { top, bottom } = tone(START.sky, START.strength, isLight);
    assert.deepEqual([token(block, "sky-top"), token(block, "sky-bottom")], [rgb(top), rgb(bottom)]);
  }
});

test("the yellow tick shows on every color, by itself or by its dark edge", () => {
  const tick = token(dark, "tick");
  const part = Number(/var\(--tick\), black (\d+)%/.exec(readFileSync(new URL("../../styles/start.css", import.meta.url), "utf8"))![1]) / 100;
  const edge = tick.map((v) => v * (1 - part));
  assert.ok(contrast(tick, edge) >= 3);
  // The ratio counts only how light the color behind is, so all grays stand for all colors.
  for (let v = 0; v <= 255; v++) {
    const ratio = Math.max(contrast(tick, [v, v, v]), contrast(edge, [v, v, v]));
    assert.ok(ratio >= 3, `${v}: ${ratio.toFixed(2)}`);
  }
});

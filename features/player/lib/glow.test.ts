import test from "node:test";
import assert from "node:assert/strict";
import { contrast, luminance, rgb } from "../../../shared/lib/sky.ts";
import { GRID, glowVars, lightsOf } from "./glow.ts";

const picture = (color: (x: number, y: number) => number[]) =>
  Array.from({ length: GRID.w * GRID.h }, (_, i) => [...color(i % GRID.w, Math.floor(i / GRID.w)), 255]).flat();
const spread = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex));

test("each side of the video gets the color that is there", () => {
  const l = lightsOf(picture((x) => (x < 8 ? [220, 20, 20] : [20, 40, 220])));
  assert.ok(rgb(l.left)[0] > 200 && rgb(l.left)[2] < 40, l.left);
  assert.ok(rgb(l.right)[2] > 200 && rgb(l.right)[0] < 40, l.right);
});

test("a colored spot wins over the gray around it, and black bars don't darken it", () => {
  const spot = lightsOf(picture((x, y) => (x < 2 && y < 5 ? [230, 120, 0] : [128, 128, 128])));
  assert.ok(spread(spot.left) > 60, spot.left);
  const bars = lightsOf(picture((x) => (x < 3 ? [0, 0, 0] : [200, 40, 160])));
  assert.ok(rgb(bars.left)[0] > 150, bars.left);
});

test("a gray cover gives a gray light, and a black one gives none", () => {
  const gray = glowVars(lightsOf(picture(() => [225, 225, 225])), false);
  assert.ok(Object.values(gray).every((hex) => spread(hex) === 0 && luminance(rgb(hex)) > 0.05), JSON.stringify(gray));
  const black = glowVars(lightsOf(picture(() => [0, 0, 0])), false);
  assert.ok(Object.values(black).every((hex) => hex === "#000000"), JSON.stringify(black));
});

test("text stays readable on every light, in both themes", () => {
  for (let r = 0; r <= 255; r += 51)
    for (let g = 0; g <= 255; g += 51)
      for (let b = 0; b <= 255; b += 51) {
        const lights = lightsOf(picture(() => [r, g, b]));
        // The faintest text there is: --muted in styles/tokens.css.
        assert.ok(contrast(rgb(glowVars(lights, false)["--glow-top"]), rgb("#d1cfe3")) >= 4.5, `dark ${r} ${g} ${b}`);
        assert.ok(contrast(rgb(glowVars(lights, true)["--glow-top"]), rgb("#494662")) >= 4.5, `light ${r} ${g} ${b}`);
      }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BASE_LOOK, DEFAULT_ACCENT, PRESETS, contrast, glassAlpha, look, rgb, saturate, tone } from "./sky.ts";

const css = readFileSync(new URL("../../styles/tokens.css", import.meta.url), "utf8");
const [dark, light] = css.split('[data-theme="light"]');
const raw = (block: string, name: string) => block.match(new RegExp(`--${name}: ([^;]+);`))![1].trim();

const JUBELINE = PRESETS.find((p) => p.name === "Jubeline")!;
const awkward = [
  { name: "yellow to white", top: "#ffff00", bottom: "#ffffff" },
  { name: "black to black", top: "#000000", bottom: "#000000" },
  { name: "mid gray", top: "#808080", bottom: "#808080" },
  { name: "very dark and very light", top: "#050505", bottom: "#fafafa" },
  { name: "red to cyan", top: "#ff0000", bottom: "#00ffff" },
  { name: "green to magenta", top: "#00ff00", bottom: "#ff00ff" },
];
const everyPair = [...PRESETS, ...awkward];

test("the Jubeline preset gets exactly the colors styles/tokens.css has", () => {
  for (const [block, isLight] of [[dark, false], [light, true]] as const) {
    const got = look(JUBELINE, 65, isLight, DEFAULT_ACCENT);
    const base = BASE_LOOK[isLight ? "light" : "dark"];
    const names: Record<string, string> = {
      "--accent": "accent", "--accent-2": "accent-2", "--on-accent": "on-accent", "--deep": "deep",
      "--solid": "solid", "--panel": "panel", "--line": "line", "--rim": "rim", "--text": "text",
      "--muted": "muted", "--shadow": "shadow", "--focus": "focus", "--scrim": "scrim", "--veil": "veil",
    };
    for (const [variable, key] of Object.entries(names)) {
      // The light block only repeats what it changes: the rest is inherited from the dark one.
      const written = new RegExp(`--${key}: `).test(block) ? raw(block, key) : raw(dark, key);
      assert.equal(got[variable], written, `${isLight ? "light" : "dark"} ${variable}`);
    }
    const written = new RegExp("--fill-rgb: ").test(block) ? raw(block, "fill-rgb") : raw(dark, "fill-rgb");
    assert.equal(got["--fill-rgb"], written);
    assert.equal(rgb(base.fill).join(" "), written);
  }
});

test("colors without hue give neutral surfaces and a neutral accent", () => {
  for (const name of ["Black", "Gray", "White"])
    for (const isLight of [false, true]) {
      const pair = PRESETS.find((p) => p.name === name)!;
      const got = look(pair, 100, isLight, DEFAULT_ACCENT);
      for (const variable of ["--accent", "--solid", "--text", "--muted", "--focus", "--accent-2"]) {
        const c = rgb(got[variable]);
        assert.ok(Math.max(...c) - Math.min(...c) <= 8, `${name} ${isLight} ${variable} is ${got[variable]}`);
      }
      const fill = got["--fill-rgb"].split(" ").map(Number);
      assert.ok(Math.max(...fill) - Math.min(...fill) <= 8, `${name} fill`);
    }
});

test("colored choices give surfaces and an accent in their own hue", () => {
  const hue = (c: number[]) => {
    const [r, g, b] = c.map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return h * 60;
  };
  const apart = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  for (const name of ["Forest", "Sunset", "Ocean"]) {
    const pair = PRESETS.find((p) => p.name === name)!;
    for (const isLight of [false, true]) {
      const got = look(pair, 100, isLight, DEFAULT_ACCENT);
      const spread = (c: number[]) => Math.max(...c) - Math.min(...c);
      assert.ok(spread(rgb(got["--accent"])) > 30, `${name} accent has color`);
      assert.ok(apart(hue(rgb(got["--accent"])), hue(rgb(tone(pair, 100, isLight).top))) < 70, `${name} accent hue`);
    }
  }
});

test("an accent the person picked is kept as picked", () => {
  assert.equal(look(PRESETS[0], 100, false, "#88cdff")["--accent"], "#88cdff");
});

for (const isLight of [false, true]) {
  test(`${isLight ? "light" : "dark"}: text, muted text, focus ring and accent stay readable on everything behind them`, () => {
    for (const pair of everyPair)
      for (const strength of [10, 65, 100]) {
        const drawn = tone(pair, strength, isLight);
        const got = look(pair, strength, isLight, DEFAULT_ACCENT);
        const solid = rgb(got["--solid"]);
        const fill = got["--fill-rgb"].split(" ").map(Number);
        const [a, b] = [rgb(drawn.top), rgb(drawn.bottom)];
        // Built here again from the CSS rules, not taken from sky.ts.
        const sky: number[][] = [];
        for (let i = 0; i <= 10; i++) {
          const blend = a.map((v, k) => v + ((b[k] - v) * i) / 10);
          sky.push(blend, saturate(blend, 1.6));
        }
        const glass = glassAlpha(isLight).flatMap((alpha) => sky.map((s) => fill.map((v, k) => v * alpha + s[k] * (1 - alpha))));
        const where: [string, number[]][] = [
          ...sky.map((c, i) => ["sky " + i, c] as [string, number[]]),
          ["solid", solid],
          ...glass.map((c, i) => ["glass " + i, c] as [string, number[]]),
        ];
        for (const [place, back] of where) {
          for (const [token, min] of [["--text", 4.5], ["--muted", 4.5], ["--focus", 3]] as const) {
            const ratio = contrast(rgb(got[token]), back);
            assert.ok(ratio >= min, `${pair.name} @${strength}: ${token} on ${place} is ${ratio.toFixed(2)}:1`);
          }
        }
        // The label of a solid button and of the primary button.
        assert.ok(contrast(rgb(got["--text"]), solid) >= 4.5, `${pair.name}: solid button`);
        for (const back of [got["--accent"], got["--accent-2"]])
          assert.ok(contrast(rgb(got["--on-accent"]), rgb(back)) >= 4.5, `${pair.name}: label on ${back}`);
        // Controls sit on the solid surface or the glass: the accent must be no harder to see than Jubeline's.
        const worst = (l: ReturnType<typeof look>, p: typeof pair, st: number) => {
          const d = tone(p, st, isLight);
          const [x, y] = [rgb(d.top), rgb(d.bottom)];
          const f = l["--fill-rgb"].split(" ").map(Number);
          const backs = [rgb(l["--solid"])];
          for (let i = 0; i <= 10; i++) {
            const blend = x.map((v, k) => v + ((y[k] - v) * i) / 10);
            for (const s of [blend, saturate(blend, 1.6)])
              for (const alpha of glassAlpha(isLight)) backs.push(f.map((v, k) => v * alpha + s[k] * (1 - alpha)));
          }
          return Math.min(...backs.map((back) => contrast(rgb(l["--accent"]), back)));
        };
        const floor = Math.min(3, worst(look(JUBELINE, 65, isLight, DEFAULT_ACCENT), JUBELINE, 65));
        const seen = worst(got, pair, strength);
        assert.ok(seen >= floor - 0.01, `${pair.name} @${strength}: accent is ${seen.toFixed(2)}:1, floor ${floor.toFixed(2)}`);
      }
  });
}

test("every custom accent gets a readable label on both ends of the primary button", () => {
  const mixed = (a: string, b: string) => rgb(a).map((v, i) => v * 0.45 + rgb(b)[i] * 0.55);
  const steps = [0, 51, 102, 153, 204, 255];
  for (const isLight of [false, true])
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const accent = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
      for (const pair of [PRESETS[0], JUBELINE, PRESETS[2]]) {
        const got = look(pair, 65, isLight, accent);
        for (const [name, value] of Object.entries(got)) assert.ok(typeof value === "string" && value.length > 0, `${accent} ${name}`);
        const label = rgb(got["--on-accent"]);
        assert.ok(contrast(label, rgb(got["--accent"])) >= 4.5, `${accent}: label on the start`);
        assert.ok(contrast(label, mixed(got["--accent"], got["--accent-2"])) >= 4.5, `${accent}: label on the end`);
      }
    }
});

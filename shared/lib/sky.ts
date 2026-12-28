/** The two background colors, as `#rrggbb`. */
export type Pair = { top: string; bottom: string };

export const PRESETS: (Pair & { name: string })[] = [
  { name: "Black", top: "#000000", bottom: "#5a5a5e" },
  { name: "Gray", top: "#a1a1a6", bottom: "#48484c" },
  { name: "White", top: "#ffffff", bottom: "#b4b4ba" },
  { name: "Jubeline", top: "#2f2f33", bottom: "#111113" },
  { name: "Sunset", top: "#ff8a3c", bottom: "#c8307c" },
  { name: "Ocean", top: "#1fb6d4", bottom: "#2446c8" },
  { name: "Forest", top: "#5fb65a", bottom: "#0f6a5c" },
  { name: "Rose", top: "#ff6fa8", bottom: "#6f3fe0" },
  // One step away from OLD_START, so that picking it is not taken for never having picked.
  { name: "Violet", top: "#8c6cff", bottom: "#2f6bff" },
];

/**
 * Luminance limits for the drawn background. Text sits straight on it on the site pages, so
 * these leave room for --muted (the faintest text token) at 4.5:1. sky.test.ts checks them.
 */
const DARK_MAX = 0.095;
const LIGHT_MIN = 0.5;

export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** WCAG relative luminance of 0-255 channels, from 0 (black) to 1 (white). */
export function luminance(color: number[]) {
  const [r, g, b] = color.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Fits the chosen colors to the theme: toward black in dark, toward white in light.
 * Both colors move by the same amount, so the picked contrast between them survives.
 *
 * @param pair - validated `#rrggbb` colors (see clean() in features/settings/safe.ts)
 * @param strength - 0 to 100, the user's color strength
 * @returns the colors to draw, plus `fit`: how much of the picked color the theme allows
 *   (1 means it is shown as picked at full strength)
 */
export function tone(pair: Pair, strength: number, light: boolean): Pair & { fit: number } {
  const end = light ? 255 : 0;
  const move = (hex: string, by: number) => rgb(hex).map((v) => Math.round(end + (v - end) * by));
  const fits = (by: number) =>
    [pair.top, pair.bottom].every((hex) => {
      const lum = luminance(move(hex, by));
      return light ? lum >= LIGHT_MIN : lum <= DARK_MAX;
    });
  let fit = 1;
  if (!fits(1)) {
    // Luminance only moves one way as `by` grows, so halving the range finds the limit.
    let low = 0;
    for (let i = 0; i < 10; i++) {
      const mid = (low + fit) / 2;
      if (fits(mid)) low = mid;
      else fit = mid;
    }
    fit = low;
  }
  const draw = (hex: string) =>
    "#" + move(hex, (fit * strength) / 100).map((v) => v.toString(16).padStart(2, "0")).join("");
  return { top: draw(pair.top), bottom: draw(pair.bottom), fit };
}

/* ---------------------------------------------------------------------------------------------
 * Surfaces: everything that sits on top of the background (cards, panels, pop-ups, text, accent).
 * They used to be fixed violet. Now they take the hue and the colorfulness of the drawn background.
 * ------------------------------------------------------------------------------------------- */

/** This accent is not a color of its own: it follows the background. */
export const FOLLOW_ACCENT = "#b4a4ff";

/** What a new install starts with: the mango of the logo on dark gray. styles/tokens.css has the same look. */
export const START = {
  accent: "#ffc43a",
  sky: { top: "#2f2f33", bottom: "#111113" },
  strength: 65,
};
/** The end of the primary button, for the mango accent. Turning BASE's pink to it would give a green. */
const START_SECOND = "#ff9d52";

/** What an install started with until the end of 2026. Settings that still hold it were never changed. */
export const OLD_START: { accent: string; sky: Pair } = { accent: FOLLOW_ACCENT, sky: { top: "#8b6cff", bottom: "#2f6bff" } };

/**
 * The look on OLD_START's background. Every other look is turned and faded from here.
 * `#rrggbbaa` colors keep their alpha. `fill` is the glass tint: tokens.css adds its alpha.
 */
const SHARED = {
  accent: FOLLOW_ACCENT,
  accent2: "#ff7ab8",
  onAccent: "#17132e",
  deep: "#15132e",
  scrim: "#08071da1",
  veil: "#0a0720a8",
};
const BASE = {
  dark: {
    ...SHARED,
    solid: "#211f36",
    panel: "#ffffff0f",
    line: "#ffffff24",
    rim: "#ffffff3b",
    fill: "#17152d",
    text: "#faf9ff",
    muted: "#d1cfe3",
    shadow: "0 18px 64px #06051a47, 0 3px 12px #06051a18",
    focus: "#ffe49a",
  },
  light: {
    ...SHARED,
    solid: "#f8f7ff",
    panel: "#3830650d",
    line: "#3327622b",
    rim: "#ffffffd6",
    fill: "#ffffff",
    text: "#19172c",
    muted: "#494662",
    shadow: "0 15px 50px #42266a20, 0 2px 6px #3221680c",
    focus: "#4825af",
  },
};
export const BASE_LOOK = BASE;

const COLOR = /^#([\da-f]{6})([\da-f]{2})?$/;
const toHex = (c: number[]) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");

/** Hue (0-360), saturation and lightness (both 0-1) of 0-255 channels. */
function toHsl(c: number[]) {
  const [r, g, b] = c.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl([h, s, l]: number[]) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((((h % 360) + 360) % 360) / 60) % 2 - 1));
  const m = l - c / 2;
  const sector = Math.floor((((h % 360) + 360) % 360) / 60);
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][sector];
  return [r, g, b].map((v) => Math.min(255, Math.max(0, Math.round((v + m) * 255))));
}

/** Turns the hue of a `#rrggbb` or `#rrggbbaa` color by `turn` degrees and multiplies its saturation by `fade`. */
function recolor(color: string, turn: number, fade: number) {
  const m = COLOR.exec(color);
  if (!m || (turn === 0 && fade === 1)) return color;
  const [h, s, l] = toHsl(rgb("#" + m[1]));
  return toHex(fromHsl([h + turn, Math.min(1, s * fade), l])) + (m[2] ?? "");
}

/** Hue and colorfulness (0-255 channel spread, averaged) of a drawn background. */
function feel(drawn: Pair) {
  const colors = [drawn.top, drawn.bottom].map((hex) => rgb(hex));
  let x = 0;
  let y = 0;
  let chroma = 0;
  for (const c of colors) {
    const spread = Math.max(...c) - Math.min(...c);
    const angle = (toHsl(c)[0] * Math.PI) / 180;
    x += spread * Math.cos(angle);
    y += spread * Math.sin(angle);
    chroma += spread / colors.length;
  }
  return { hue: (Math.atan2(y, x) * 180) / Math.PI, chroma };
}

/** Channel spread below which a background counts as having no color. */
const NOISE = 8;

/** The strength BASE was made at. */
const BASE_STRENGTH = 65;

/** The WCAG ratio between two 0-255 colors. */
export function contrast(a: number[], b: number[]) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

const over = (top: number[], alpha: number, base: number[]) => top.map((v, i) => v * alpha + base[i] * (1 - alpha));
const alphaOf = (color: string) => (COLOR.exec(color)?.[2] ? parseInt(COLOR.exec(color)![2], 16) / 255 : 1);

/** What `backdrop-filter: saturate(1.6)` does to a color, as CSS defines it. */
export function saturate(c: number[], by = 1.6) {
  const [r, g, b] = c;
  const out = [
    (0.213 + 0.787 * by) * r + (0.715 - 0.715 * by) * g + (0.072 - 0.072 * by) * b,
    (0.213 - 0.213 * by) * r + (0.715 + 0.285 * by) * g + (0.072 - 0.072 * by) * b,
    (0.213 - 0.213 * by) * r + (0.715 - 0.715 * by) * g + (0.072 + 0.928 * by) * b,
  ];
  return out.map((v) => Math.min(255, Math.max(0, v)));
}

/** How see-through the glass tint is at a glass strength of 0 and of 100 (styles/tokens.css). */
export const glassAlpha = (light: boolean) => (light ? [0.94, 0.56] : [0.92, 0.55]);

/**
 * Every color text or a control can really sit on: the drawn background (also as the glass blurs and
 * saturates it), the solid surface, and the glass tint over the background at both glass extremes.
 * `controls` are the ones buttons, sliders and selected items sit on.
 */
function behind(drawn: Pair, light: boolean, solid: number[], fill: number[], panel: string) {
  const [a, b] = [rgb(drawn.top), rgb(drawn.bottom)];
  const sky: number[][] = [];
  for (let step = 0; step <= 10; step++) {
    const blend = a.map((v, i) => v + ((b[i] - v) * step) / 10);
    sky.push(blend, saturate(blend));
  }
  const panelRgb = rgb(panel.slice(0, 7));
  const panelAlpha = alphaOf(panel);
  const glass = glassAlpha(light).flatMap((alpha) => sky.map((s) => over(fill, alpha, s)));
  const controls = [solid, ...glass];
  const all = [...sky, ...controls, ...controls.map((c) => over(panelRgb, panelAlpha, c))];
  return { all, controls };
}

/** Moves a color's lightness a step at a time until `min` holds against everything in `backs`. */
function legible(color: string, backs: number[][], min: number, lighter: boolean) {
  const m = COLOR.exec(color)!;
  const holds = (c: number[]) => backs.every((back) => contrast(c, back) >= min);
  if (holds(rgb("#" + m[1]))) return color;
  const [h, s, l] = toHsl(rgb("#" + m[1]));
  for (let step = 1; step <= 100; step++) {
    const c = fromHsl([h, s, lighter ? Math.min(1, l + step / 100) : Math.max(0, l - step / 100)]);
    if (holds(c)) return toHex(c) + (m[2] ?? "");
  }
  return lighter ? "#ffffff" : "#000000";
}

/** The CSS variables for everything on top of the background, as `--name: value`. */
export type Look = Record<string, string>;

/**
 * Works out the surface colors from the chosen background.
 * Colors without hue (Black, Gray, White) give neutral surfaces and a neutral accent. Colored choices
 * give them their own hue. OLD_START gives exactly BASE. Text, muted text and the focus ring are then moved only as far as needed to keep 4.5:1
 * (text) and 3:1 (focus ring) against everything they can sit on.
 *
 * @param pair - validated `#rrggbb` colors (see clean() in features/settings/safe.ts)
 * @param strength - 0 to 100, the user's color strength
 * @param light - whether the light theme is on
 * @param accent - the chosen accent. FOLLOW_ACCENT follows the background; any other is kept as picked, but the start
 *   accent gets darker in the light theme, where mango is hard to see.
 */
export function look(pair: Pair, strength: number, light: boolean, accent: string): Look {
  const base = BASE[light ? "light" : "dark"];
  const here = feel(tone(pair, strength, light));
  const start = feel(tone(OLD_START.sky, BASE_STRENGTH, light));
  const turn = here.hue - start.hue;
  // The little color some neutral presets carry (Black's #5a5a5e) is not a hue: it stays neutral.
  const fade = Math.min(1.5, Math.max(0, (here.chroma - NOISE) / (start.chroma - NOISE)));
  const pick = (color: string) => recolor(color, turn, fade);

  const solid = pick(base.solid);
  const fill = pick(base.fill);
  const panel = pick(base.panel);
  const drawn = tone(pair, strength, light);
  const { all, controls } = behind(drawn, light, rgb(solid), rgb(fill), panel);

  // A control color may not look worse than BASE's accent does (the light theme
  // starts below 3:1), but it must not fall below that either.
  const ref = tone(OLD_START.sky, BASE_STRENGTH, light);
  const refBehind = behind(ref, light, rgb(base.solid), rgb(base.fill), base.panel).controls;
  const floor = Math.min(3, ...refBehind.map((back) => contrast(rgb(base.accent), back)));

  const follows = accent === FOLLOW_ACCENT;
  const starts = accent === START.accent;
  const mine = follows ? pick(base.accent) : accent;
  const lift = !light;
  const chosen = follows || starts ? legible(mine, controls, floor, lift) : mine;
  const twist = follows ? turn : toHsl(rgb(accent))[0] - toHsl(rgb(base.accent))[0];
  const wanted = follows ? pick(base.accent2) : starts ? START_SECOND : recolor(base.accent2, twist, 1);
  // The primary button runs from the accent to color-mix(accent, accent-2 55%), so the label must read on both.
  const endOf = (partner: string) => rgb(chosen).map((v, i) => v * 0.45 + rgb(partner)[i] * 0.55);
  const labels = [pick(base.onAccent), "#000000", "#ffffff"];
  const worst = (label: string, partner: string) =>
    Math.min(contrast(rgb(label), rgb(chosen)), contrast(rgb(label), endOf(partner)));
  // Keep accent-2 as worked out. If no label reads on both ends, bring accent-2 closer to the accent until one does.
  let second = wanted;
  let onAccent = labels[0];
  for (let keep = 10; keep >= 0; keep--) {
    second = keep === 10 ? wanted : toHex(rgb(wanted).map((v, i) => Math.round((v * keep + rgb(chosen)[i] * (10 - keep)) / 10)));
    const best = labels.reduce((x, y) => (worst(y, second) > worst(x, second) ? y : x));
    onAccent = labels.find((c) => worst(c, second) >= 4.5) ?? best;
    if (worst(onAccent, second) >= 4.5) break;
  }

  return {
    "--accent": chosen,
    "--accent-2": second,
    "--on-accent": onAccent,
    "--deep": pick(base.deep),
    "--solid": solid,
    "--panel": panel,
    "--line": pick(base.line),
    "--rim": pick(base.rim),
    "--fill-rgb": rgb(fill).join(" "),
    "--text": legible(pick(base.text), all, 4.5, lift),
    "--muted": legible(pick(base.muted), all, 4.5, lift),
    "--shadow": base.shadow.replace(/#[\da-f]{6,8}/g, pick),
    "--focus": legible(pick(base.focus), all, 3, lift),
    "--scrim": pick(base.scrim),
    "--veil": pick(base.veil),
  };
}

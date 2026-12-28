import { rgb, tone } from "../../../shared/lib/sky.ts";

/* The light around the video, in the colors of the song's picture. No browser code, so it can be tested. ../ui/glow.tsx
 * draws it. YouTube's player is a page of its own that a browser lets nobody look into, so the light can't follow the
 * video itself. */

/** The picture is shrunk to this many pixels first. */
export const GRID = { w: 16, h: 9 };

/** One `#rrggbb` for each side of the picture. */
export type Lights = { left: string; right: string; top: string; bottom: string };

const SIDES: Record<keyof Lights, (x: number, y: number) => boolean> = {
  left: (x) => x < GRID.w * 0.3,
  right: (x) => x >= GRID.w * 0.7,
  top: (_, y) => y < GRID.h * 0.4,
  bottom: (_, y) => y >= GRID.h * 0.6,
};

/**
 * The color of each side. Strong colors count for more than gray ones, or every side would end up brown, and black bars
 * hardly count.
 *
 * @param data - the pixels of the shrunk picture, four values each, as a canvas gives them
 */
export function lightsOf(data: ArrayLike<number>): Lights {
  const side = (inside: (x: number, y: number) => boolean) => {
    const sum = [0, 0, 0];
    let all = 0;
    for (let y = 0; y < GRID.h; y++)
      for (let x = 0; x < GRID.w; x++) {
        if (!inside(x, y)) continue;
        const at = (y * GRID.w + x) * 4;
        const c = [data[at], data[at + 1], data[at + 2]];
        const high = Math.max(...c);
        const weight = 0.02 + ((high - Math.min(...c)) / 255) * 2 + (high / 255) * 0.3;
        c.forEach((v, i) => (sum[i] += v * weight));
        all += weight;
      }
    return "#" + sum.map((v) => Math.round(v / all).toString(16).padStart(2, "0")).join("");
  };
  return { left: side(SIDES.left), right: side(SIDES.right), top: side(SIDES.top), bottom: side(SIDES.bottom) };
}

/** Evens out how bright a side is, so a dark picture gives light too. Black and gray stay without color. */
function lift(hex: string) {
  const c = rgb(hex);
  const high = Math.max(...c);
  const by = high ? Math.min(3, 170 / high) : 1;
  return "#" + c.map((v) => Math.min(255, Math.round(v * Math.max(1, by))).toString(16).padStart(2, "0")).join("");
}

/**
 * The CSS variables for styles/glow.css. The colors keep to the limits of the background (tone()), as text can lie on them.
 *
 * @param light - whether the light theme is on
 */
export function glowVars(lights: Lights, light: boolean): Record<string, string> {
  const fit = (hex: string) => tone({ top: lift(hex), bottom: lift(hex) }, 100, light).top;
  return Object.fromEntries((Object.keys(SIDES) as (keyof Lights)[]).map((side) => [`--glow-${side}`, fit(lights[side])]));
}

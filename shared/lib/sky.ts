/** The two background colors, as `#rrggbb`. */
export type Pair = { top: string; bottom: string };

export const PRESETS: (Pair & { name: string })[] = [
  { name: "Black", top: "#000000", bottom: "#5a5a5e" },
  { name: "Gray", top: "#a1a1a6", bottom: "#48484c" },
  { name: "White", top: "#ffffff", bottom: "#b4b4ba" },
  { name: "Jubeline", top: "#8b6cff", bottom: "#2f6bff" },
  { name: "Sunset", top: "#ff8a3c", bottom: "#c8307c" },
  { name: "Ocean", top: "#1fb6d4", bottom: "#2446c8" },
  { name: "Forest", top: "#5fb65a", bottom: "#0f6a5c" },
  { name: "Rose", top: "#ff6fa8", bottom: "#6f3fe0" },
];

/**
 * Luminance limits for the drawn background. Text sits straight on it on the site pages, so
 * these leave --muted (the faintest text token) at least 4.5:1. sky.test.ts checks them
 * against styles/tokens.css.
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

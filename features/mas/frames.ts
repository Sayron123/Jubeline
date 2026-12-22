/** Picks what the sprite mascots show at a moment in time. No browser code, so it can be tested. */

/** Outline of a drawing inside its cell: left, top, right, bottom. */
export type Box = [number, number, number, number];
type Look = { row: number; column: number; clockwiseDegreesFromUp: number };

/** How long one drawing takes to give way to the next. Longer shows two faces at once, shorter flickers. */
const SWITCH_MS = 40;
/** The mascot looks at the pointer when it is this close, in CSS pixels. */
const NEAR = 500;

/**
 * Where a looping animation is.
 * @param ms - length of each drawing, all above 0
 * @param now - any clock that only goes up, in ms
 * @returns the drawing `i`, how long it has been up `t`, and how far the whole loop is, `done` (0 to 1)
 */
export function at(ms: number[], now: number) {
  const total = ms.reduce((a, b) => a + b, 0);
  const into = now % total;
  let t = into;
  let i = 0;
  while (i < ms.length - 1 && t >= ms[i]) t -= ms[i++];
  return { i, t, done: into / total };
}

/**
 * The two neighboring cells of a smooth sheet to show, and how to combine them.
 * A drawing sits at the middle of its time slot and moves evenly to the next, so the shape never stands still.
 * Its cells `i * steps` to `i * steps + steps - 1` show that drawing only. See scripts/smooth-sheet.py.
 * @returns cells `a` and `b`, the share of `b` in `mix` (0 to 1), and the place in the loop `pos`, where 2 is
 * exactly drawing 2. `aPos` and `bPos` are the places the two cells were made for.
 */
export function blend(ms: number[], now: number, steps: number) {
  const n = ms.length;
  const { i, t } = at(ms, now);
  const d = ms[i];
  const u = (t / d) * steps - 0.5;
  const low = Math.floor(u);
  let mix = u - low;
  // Between two drawings the look changes fast, while the shape keeps its pace.
  const half = Math.min(SWITCH_MS / 2, d / (2 * steps));
  if (low < 0) mix = 0.5 + 0.5 * Math.min(1, t / half);
  else if (low === steps - 1) mix = 0.5 - 0.5 * Math.min(1, (d - t) / half);
  const all = n * steps;
  const a = i * steps + low;
  const place = (cell: number) => (cell + 0.5) / steps - 0.5;
  return { a: (a + all) % all, b: (a + 1) % all, mix, pos: i + t / d - 0.5, aPos: place(a), bPos: place(a + 1) };
}

/** The outline at a place in the loop. Places wrap around in both directions. */
function outline(boxes: Box[], pos: number): Box {
  const n = boxes.length;
  const low = Math.floor(pos);
  const from = boxes[(low + n) % n];
  const to = boxes[(low + 1 + n) % n];
  return from.map((v, k) => v + (to[k] - v) * (pos - low)) as Box;
}

/**
 * Where to draw a cell made for place `from` so that its outline fits place `to`.
 * @returns x, y, width and height for the whole cell, in cell pixels
 */
export function fit(boxes: Box[], from: number, to: number, width: number, height: number): Box {
  const a = outline(boxes, from);
  const b = outline(boxes, to);
  const sx = (b[2] - b[0]) / (a[2] - a[0]);
  const sy = (b[3] - b[1]) / (a[3] - a[1]);
  return [b[0] - a[0] * sx, b[1] - a[1] * sy, width * sx, height * sy];
}

/** The drawing that looks towards a point `dx`, `dy` CSS pixels from the mascot's middle, or null when it is too far. */
export function lookAt(list: Look[], dx: number, dy: number): Look | null {
  if (Math.hypot(dx, dy) >= NEAR) return null;
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const gap = (l: Look) => Math.abs(((deg - l.clockwiseDegreesFromUp + 900) % 360) - 180);
  return list.reduce((best, l) => (gap(l) < gap(best) ? l : best));
}

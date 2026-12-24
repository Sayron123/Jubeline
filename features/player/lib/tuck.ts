/*
 * When the phone's song bar hides and comes back: finger up hides it, finger down brings it back. No browser code,
 * so it can be tested. ../ui/phone/tuck.ts listens to the fingers and moves the bar.
 *
 * Only the finger or the mouse wheel decides, never how far a list has scrolled. So the bounce at the end of a list
 * does nothing, and a page with nothing to scroll works the same.
 */

/** A movement in one direction must be this long, in pixels. A tap or a shaking finger is shorter. */
export const STEP = 16;
/** After this much movement it is clear whether a swipe goes sideways. */
const SLOP = 8;

/** Every function that takes a movement returns whether the bar changed. */
export function makeTuck() {
  let low = false;
  /** Where the finger is, and the furthest it came against the direction that would change the bar. */
  let at = 0;
  let edge = 0;
  /** The list that is scrolled away from its top. */
  let away: object | null = null;
  let from: { x: number; y: number; clear: boolean } | null = null;

  function track(y: number) {
    at = y;
    edge = low ? Math.min(edge, y) : Math.max(edge, y);
    return Math.abs(y - edge) >= STEP && turn(!low);
  }

  function turn(next: boolean) {
    const changed = low !== next;
    low = next;
    edge = at;
    return changed;
  }

  return {
    /** The bar is hidden. */
    isLow: () => low,
    start(x: number, y: number) {
      from = { x, y, clear: false };
      at = edge = y;
    },
    move(x: number, y: number) {
      if (!from) return false;
      if (!from.clear) {
        const [dx, dy] = [Math.abs(x - from.x), Math.abs(y - from.y)];
        if (Math.max(dx, dy) < SLOP) return false;
        // A sideways swipe stays one until the finger lifts.
        if (dx > dy) {
          from = null;
          return false;
        }
        from.clear = true;
      }
      return track(y);
    },
    /** The finger lifted, a second one came down, or the browser took over. */
    end() {
      from = null;
    },
    /** The mouse wheel, in pixels. Rolling down reads on, as a finger moving up does. */
    wheel: (dx: number, dy: number) => Math.abs(dy) > Math.abs(dx) && track(at - dy),
    /** A list scrolled. The bar is back once it reaches its very top, but not while it has yet to leave it. */
    scrolled(list: object, top: number) {
      if (top > 0) away = list;
      if (top > 0 || away !== list) return false;
      away = null;
      return turn(false);
    },
    /** For a new page, a new song, an error, the Tab key and the handle. */
    show: () => turn(false),
  };
}

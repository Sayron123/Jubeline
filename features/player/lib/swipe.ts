/*
 * What a finger on the swipe page means: up for the next song, down for the one before. No browser code, so it can be
 * tested. ../ui/phone/swipe.tsx listens to the finger and moves the card.
 */
export type Way = "next" | "prev";

/** After this much movement it is clear that a finger swipes and doesn't tap. */
const SLOP = 8;
/** A slow swipe must be this long, in pixels. */
const FAR = 64;
/** A quick one can be shorter. */
const FLICK = { far: 24, speed: 0.45 }; // pixels, and pixels in a millisecond

export function makeSwipe() {
  let from: { id: number; x: number; y: number; at: number } | null = null;
  let held = false;

  return {
    /** A second finger ends the swipe: it is not meant for the card. */
    start(id: number, x: number, y: number, at: number) {
      from = from ? null : { id, x, y, at };
      held = false;
    },
    /** How far the card follows the finger, or null while this is no swipe. */
    move(id: number, x: number, y: number): number | null {
      if (from?.id !== id) return null;
      const dx = Math.abs(x - from.x);
      const dy = y - from.y;
      if (!held) {
        if (Math.max(dx, Math.abs(dy)) < SLOP) return null;
        if (dx > Math.abs(dy)) {
          from = null; // sideways
          return null;
        }
        held = true;
      }
      return dy;
    },
    /** The finger left the page. */
    end(id: number, y: number, at: number): Way | null {
      if (from?.id !== id) return null;
      const dy = y - from.y;
      const speed = Math.abs(dy) / Math.max(1, at - from.at);
      const far = Math.abs(dy) >= FAR || (Math.abs(dy) >= FLICK.far && speed >= FLICK.speed);
      const swiped = held && far;
      from = null;
      held = false;
      return swiped ? (dy < 0 ? "next" : "prev") : null;
    },
    cancel() {
      from = null;
      held = false;
    },
  };
}

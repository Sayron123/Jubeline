/*
 * The sheet of controls on a phone's Home: down it shows the song and its buttons, up also the volume and the
 * queue. No browser code, so it can be tested. ../ui/phone/sheet.ts moves it under a finger.
 *
 * `offset` is how far the sheet is pushed down, from 0 (up) to `drop` (down). Speeds are in pixels per
 * millisecond, and positive ones go down.
 */

/** A finger this fast decides by its direction alone, however far it came. */
export const FLICK = 0.4;
/** A slow finger must take the sheet this part of the way, or it goes back. */
const FAR = 1 / 3;
/** With less to reveal than this, two positions make no sense and the page just scrolls. */
export const MIN_DROP = 64;
/** The speed is read over the last moments only, so a finger that rests before letting go has none. */
const RECENT = 100;

/**
 * How far the sheet can go down, or 0 where there is only the plain scrolling page: a phone held sideways, which
 * styles/phone.css lays out in columns, and a screen so short that little more would show.
 *
 * @param spare - the height under the song's buttons when the sheet is up
 */
export function dropFor(spare: number, screen: { width: number; height: number }): number {
  const sideways = screen.width >= 480 && screen.height <= 500;
  return !sideways && spare >= MIN_DROP ? Math.round(spare) : 0;
}

export type Sample = { y: number; at: number };

/** The finger's speed as it let go. */
export function speedOf(samples: Sample[], now: number): number {
  const recent = samples.filter((s) => now - s.at <= RECENT);
  if (recent.length < 2) return 0;
  const [first, last] = [recent[0], recent[recent.length - 1]];
  return (last.y - first.y) / Math.max(1, last.at - first.at);
}

/** Whether the sheet goes up after being let go. */
export function settle({ offset, drop, speed, wasUp }: { offset: number; drop: number; speed: number; wasUp: boolean }) {
  if (Math.abs(speed) >= FLICK) return speed < 0;
  const moved = wasUp ? offset : drop - offset;
  return moved > drop * FAR ? !wasUp : wasUp;
}

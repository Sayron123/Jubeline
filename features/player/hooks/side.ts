import { useSyncExternalStore } from "react";
import { arrange, makeSide, type Layout } from "../lib/side";
import { floating } from "./float";

const side = makeSide(() => localStorage);
const fans = new Set<() => void>();
let now: Layout = { open: true, stacked: false };

let media: MediaQueryList | undefined;
const narrow = () => (media ??= matchMedia("(max-width: 749px)"));

/** Measuring makes the browser lay out the page, so it happens when the window changes and not on every render. */
function measure() {
  // The phone layout has no sidebar. Behind the Android app's floating window, which is narrow too, the page keeps the
  // layout it had. The window can get small a moment before floating() says so.
  if (floating() || window.innerWidth < 750) return;
  const next = arrange({ width: window.innerWidth, height: window.innerHeight }, side.get());
  if (next.open !== now.open || next.stacked !== now.stacked) now = next;
}
function update() {
  measure();
  for (const fan of fans) fan();
}

function subscribe(fan: () => void) {
  if (!fans.size) {
    measure();
    window.addEventListener("resize", update);
    // The floating window opened or closed. Its own "resize" can come too early, and media queries change after that.
    window.addEventListener("jubeline-hidden", update);
    narrow().addEventListener("change", update);
  }
  fans.add(fan);
  return () => {
    fans.delete(fan);
    if (fans.size) return;
    window.removeEventListener("resize", update);
    window.removeEventListener("jubeline-hidden", update);
    narrow().removeEventListener("change", update);
  };
}
function read() {
  if (!fans.size) measure();
  return now;
}
const server = () => now;

/** How the website's page is laid out on a PC or tablet. */
export const useSide = () => useSyncExternalStore(subscribe, read, server);

/** Opens or closes the sidebar, and remembers it on this device. */
export function toggleSide() {
  side.set(!now.open);
  update();
}

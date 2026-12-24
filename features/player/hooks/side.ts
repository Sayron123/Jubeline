import { useSyncExternalStore } from "react";
import { arrange, makeSide, type Layout } from "../lib/side";
import { floating } from "./float";

const side = makeSide(() => localStorage);
const fans = new Set<() => void>();
let now: Layout = { open: true, stacked: false };

/** Measuring makes the browser lay out the page, so it happens when the window changes and not on every render. */
function measure() {
  // Behind the Android app's floating window the page keeps the layout it had.
  if (floating()) return;
  const next = arrange({ width: window.innerWidth, height: window.innerHeight }, side.get());
  if (next.open !== now.open || next.stacked !== now.stacked) now = next;
}
function update() {
  measure();
  for (const fan of fans) fan();
}

function subscribe(fan: () => void) {
  if (!fans.size) {
    window.addEventListener("resize", update);
    window.addEventListener("jubeline-hidden", update); // the floating window opened or closed
  }
  fans.add(fan);
  return () => {
    fans.delete(fan);
    if (fans.size) return;
    window.removeEventListener("resize", update);
    window.removeEventListener("jubeline-hidden", update);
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

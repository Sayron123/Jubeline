import { useSyncExternalStore } from "react";
import { desktop, invoke } from "@/features/dev/bridge";
import { decide, type Happened } from "../lib/away";
import { full } from "./full";

/** What the rule needs from the player, from its latest render. */
export type Player = {
  /** The window is the mini player (useWindowState().mini). */
  small: boolean;
  /** Read live: a song plays, loads, or is between two songs (isSounding). */
  sounding: () => boolean;
  pause: () => void;
  resume: () => void;
};

const nothing = () => null;

let hidden = false;
let held = false;
let player: Player | null = null;

/**
 * Takes one step of the rule in ../lib/away.ts. Desktop app only.
 * @param what - what happened
 */
function step(what: Happened) {
  if (!player || !desktop()) return;
  const p = player;
  const r = decide(what, { hidden, small: p.small, sounding: p.sounding(), held });
  held = r.held;
  switch (r.step) {
    case "mini":
      // Rust shrinks the window, or brings a minimized mini player back, without taking focus. If that fails
      // while the window is hidden, the song stops: it must never play where it can't be seen.
      // It also ends the window's full screen. The page follows after: its own message to the window, if it came
      // first, would bring the window back large and in front.
      invoke("shrink", { on: true }).then(full.leave, () => {
        if (hidden) {
          held = true;
          p.pause();
        }
      });
      break;
    case "minimize":
      void invoke("minimize").catch(() => {});
      break;
    case "pause":
      p.pause();
      break;
    case "resume":
      p.resume();
      break;
  }
}

/** Rust sends `jubeline-hidden` on every resize and focus change (main.rs), so only changes count. */
function heard(ev: Event) {
  const now = (ev as CustomEvent).detail === true;
  if (now === hidden) return;
  hidden = now;
  step(now ? "hidden" : "shown");
}

/** While the player is away (Settings, Sign in) nothing plays and nothing listens, so it starts afresh. */
function listen() {
  if (!desktop()) return () => {};
  hidden = false;
  held = false;
  window.addEventListener("jubeline-hidden", heard);
  return () => window.removeEventListener("jubeline-hidden", heard);
}

/**
 * Keeps the video on screen whenever music plays in the desktop app (the rule in ../lib/away.ts). Call it on
 * every render with the player's latest state; the player reports its own steps through `away`. Does nothing
 * on the website and in the phone apps.
 */
export function useAway(latest: Player) {
  player = latest;
  useSyncExternalStore(listen, nothing, nothing);
}

/** The steps the player reports. */
export const away = {
  /** The Minimize button. */
  minimize: () => step("minimize"),
  /** Call before the music starts, so the window is on screen first or at the same time. */
  play: () => step("play"),
  /** The YouTube player began playing or loading. */
  sound: () => step("sound"),
};

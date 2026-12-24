import { useSyncExternalStore } from "react";
import { desktop } from "@/features/dev/bridge";
import { decide, type Happened } from "../lib/tab";
import { phonePlugin } from "./plugin";

/** What the rule needs from the player, from its latest render. */
type Player = {
  /** Read live: a song plays or loads. */
  sounding: () => boolean;
  pause: () => void;
  resume: () => void;
};

const nothing = () => null;
/** The desktop app and the Android app have their own rules (away.ts and float.ts). */
const mine = () => !desktop() && !phonePlugin("PhoneSong");

let player: Player | null = null;
let held = false;

function step(what: Happened) {
  if (!player || !mine()) return "none";
  const r = decide(what, { hidden: document.hidden, sounding: player.sounding(), held });
  held = r.held;
  if (r.step === "pause") player.pause();
  else if (r.step === "resume") player.resume();
  return r.step;
}

const changed = () => void step(document.hidden ? "hidden" : "shown");

function listen() {
  held = false;
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}

/**
 * Pauses the music while the website's tab is hidden (the rule in ../lib/tab.ts). Call it on every render with the
 * player's latest state; the player reports its own steps through `tab`. Does nothing in the desktop and Android apps.
 */
export function useTab(latest: Player) {
  player = latest;
  useSyncExternalStore(listen, nothing, nothing);
}

/** The steps the player reports. */
export const tab = {
  /** Call before music starts. True when it has to wait for the tab, so don't start it. */
  waits: () => {
    if (step("play") !== "wait") return false;
    // Works for a press in the pop-out mini player. Otherwise the browser ignores it.
    window.focus();
    return true;
  },
  /** The YouTube player began playing or loading. */
  sound: () => void step("sound"),
};

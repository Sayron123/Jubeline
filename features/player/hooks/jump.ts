import { useSyncExternalStore } from "react";
import { useGo } from "@/shared/nav";
import { makeJump, type Place } from "../lib/jump";
import { inApp } from "./float";
import { phonePlugin } from "./plugin";

const phone = phonePlugin("PhoneJump"); // JumpPlugin.java
const nothing = () => null;

/** From the player's latest render. */
let open: (to: Place) => void = () => {};
let go: (path: string) => void = () => {};
let players = 0;
let connected = false;

/** Screens without the player. Sign in is not one of them: nothing may interrupt it, so there the place waits. */
const AWAY = ["/remote", "/settings"];

const jump = makeJump({
  where: () => (players ? (inApp() ? "here" : "wait") : AWAY.includes(window.location.pathname) ? "away" : "wait"),
  open: (to) => open(to),
  leave: () => go("/player"),
  after: (run) => setTimeout(run),
});

function listen() {
  if (!phone) return () => {};
  players++;
  // Once per page: the listeners of Android's plugins stay.
  if (!connected) phone.on("open", jump.ask);
  connected = true;
  // Sent when the app is back from the floating window or from out of sight (float.ts).
  window.addEventListener("jubeline-hidden", jump.look);
  jump.look();
  return () => {
    window.removeEventListener("jubeline-hidden", jump.look);
    players--;
  };
}

/**
 * Opens the place that was chosen from the menu under the Android app's icon (the rules in ../lib/jump.ts). Call it on
 * every render of the player. Does nothing on the website, on a computer and on an iPhone.
 */
export function useJump(show: (to: Place) => void) {
  const to = useGo();
  if (phone) {
    open = show;
    go = to;
  }
  useSyncExternalStore(listen, nothing, nothing);
}

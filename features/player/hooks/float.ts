import { useCallback, useSyncExternalStore } from "react";
import type { Track } from "@/shared/lib/types";
import { answer, decide, mayPlay, onlyVideo, pressOf, seenOf, type Press, type Pressed, type Seen } from "../lib/float";
import { phonePlugin } from "./plugin";

/** What the rules need from the player, from its latest render. */
type Player = {
  track?: Track;
  /** The queue is loaded and the player can take a song. */
  ready: boolean;
  /** Read live: a song plays or loads. */
  sounding: () => boolean;
  run: Record<Press, () => void>;
  /** The video's place on the page changed (hooks/room.ts). */
  moved: () => void;
  /** The video is out of sight, so no other rule may start the song again later. */
  gone: () => void;
};

const phone = phonePlugin("PhoneSong"); // SongPlugin.java
const nothing = () => null;

let player: Player | null = null;
/** Players on the page. For a moment there are two when someone signs in or out, and none on other pages. */
let players = 0;
let seen: Seen = "app";
let held = false;
let alone = false;
/** A song has played since the player was opened. Before that there is no notification. */
let played = false;
/** What Android was last told, so that it only hears about changes. */
let sent = "";
/** A button that opened the app, until the video is in sight. */
let waiting: Pressed | null = null;
/** The sizes of the page and of the video's place on it, from before the floating window. */
let kept = { page: { width: 0, height: 0 }, deck: { width: 0, height: 0 } };

/** Whether the page shows nothing but the video (styles/float.css). */
export const floating = () => alone;

/** Whether a song may start now. False only in the Android app, while nobody can see the video. */
export const inSight = () => mayPlay(seen);

/** Whether the microphone may be on. False only in the Android app, in the floating window and out of sight. */
export const inApp = () => seen === "app";

/** Notes how large the page is. It keeps that size in the floating window, so everything is where it was afterwards. */
export function keep(page: HTMLElement, video: Element | null) {
  if (!phone) return;
  // In full screen the video takes no room on the page.
  const deck = document.fullscreenElement ? null : video?.getBoundingClientRect();
  kept = {
    page: { width: page.offsetWidth, height: page.offsetHeight },
    deck: { width: deck?.width ?? 0, height: deck?.height ?? 0 },
  };
}

/** Shows only the video, or the page again. */
function lay() {
  const page = { width: window.innerWidth, height: window.innerHeight };
  const now = players > 0 && onlyVideo(seen, alone, page, !!document.querySelector(".deck .screen"));
  if (now === alone) return;
  alone = now;
  const root = document.documentElement;
  root.toggleAttribute("data-float", now);
  for (const [name, size] of Object.entries(kept))
    for (const [side, px] of Object.entries(size))
      if (now) root.style.setProperty(`--kept-${name}-${side}`, px + "px");
      else root.style.removeProperty(`--kept-${name}-${side}`);
  player?.moved();
}

/** Tells Android which song there is and whether it plays: for the notification, and whether leaving opens the window. */
function tell() {
  if (!phone || !player || !players) return;
  const playing = player.sounding();
  played ||= playing;
  const { track } = player;
  if (!track) played = false;
  const now = track && played ? { title: track.title, channel: track.channel, art: track.thumb, playing } : {};
  const text = JSON.stringify(now);
  if (text === sent) return;
  sent = text;
  phone.call("tell", now).catch(() => (sent = ""));
}

function apply() {
  if (!player || !players) return;
  const r = decide(seen, { sounding: player.sounding(), held });
  held = r.held;
  if (r.step === "pause") player.run.pause();
  else if (r.step === "resume") player.run.play();
}

function press(next: Pressed) {
  if (!player) return;
  const what = answer(next, { seen, ready: players > 0 && player.ready, sounding: player.sounding() });
  waiting = what === "wait" ? next : null;
  if (what !== "wait" && what !== "ignore") player.run[what]();
}

function see(next: Seen) {
  if (next === seen) return;
  const before = seen;
  seen = next;
  lay();
  if (next === "hidden") player?.gone();
  apply();
  // The desktop app's word for a window that is out of sight. It ends everything that uses the microphone, and rests
  // the moving background.
  if ((before === "app") !== (next === "app"))
    window.dispatchEvent(new CustomEvent("jubeline-hidden", { detail: next !== "app" }));
  if (waiting) press(waiting);
}

/** Connects once per page: the listeners of Android's plugins stay. */
let connected = false;
function connect() {
  if (!phone || connected) return;
  connected = true;
  let heard = false;
  phone.on("seen", (raw) => {
    const at = seenOf(raw);
    if (!at) return;
    heard = true;
    see(at);
  });
  phone.on("press", (raw) => {
    const next = pressOf(raw);
    if (next) press(next);
  });
  // Only when nothing newer was heard in the meantime.
  phone.call("look").then((raw) => {
    const at = seenOf(raw);
    if (at && !heard) see(at);
  }, nothing);
}

/** While the player is away (Sign in, a page of text) its song is gone, and so are the notification and the window. */
function listen() {
  if (!phone) return () => {};
  players++;
  connect();
  window.addEventListener("resize", lay);
  return () => {
    window.removeEventListener("resize", lay);
    players--;
    lay();
    played = held = false;
    waiting = null;
    sent = "";
    phone.call("tell", {}).catch(nothing);
  };
}

/**
 * The Android app's floating window and music notification (the rules in ../lib/float.ts). Call it on every render with
 * the player's latest state. Does nothing on the website, on a computer and on an iPhone.
 */
export function useFloat(latest: Player, playing: boolean) {
  if (phone) player = latest;
  const { track, ready } = latest;
  const changed = useCallback(() => {
    tell();
    if (waiting) press(waiting);
    return () => {};
    // Everything is read through `player`. These only say when to look again.
  }, [track?.id, track?.title, ready, playing]);
  useSyncExternalStore(listen, nothing, nothing);
  useSyncExternalStore(changed, nothing, nothing);
}

/** Call it when the YouTube player changed its state: a song that started unseen is paused, and Android is told. */
export function heardPlayer() {
  if (!phone) return;
  apply();
  tell();
}

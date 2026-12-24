/*
 * One hum search, from the press to the songs. No browser code, so it can be tested. ./hum.tsx connects it to the
 * microphone, the server and the player.
 */
import type { HumSong, Match } from "./types.ts";
import type { Track } from "@/shared/lib/types";
import { MAX_SECONDS, MIN_SECONDS, toWav } from "./wav.ts";

/** The microphone sends ten chunks a second. */
const PER_SECOND = 10;
/** Chunks louder than the gate that a melody has at least. Less than half a second is a cough or a click. */
const HEARD = 5;
/** A microphone that sends nothing must not leave the panel waiting. */
const STUCK_MS = (MAX_SECONDS + 4) * 1000;
const SEND_MS = 20_000;

export type Problem = { text: string; tip?: string };

export type HumState =
  | { at: "off" | "ready" | "opening" | "looking" }
  | { at: "listening"; left: number; enough: boolean }
  /** `picking` is the song that is being found on YouTube, or -1. */
  | { at: "found"; songs: HumSong[]; picking: number }
  | ({ at: "problem" } & Problem);

export type HumDeps = {
  mic: (onPcm: (pcm: ArrayBuffer, level: number) => void) => Promise<{ stop: () => void }>;
  /** The microphone's turn, or null while something else records. */
  claim: () => (() => void) | null;
  /** How loud a sound must be to count, from the sensitivity in Settings. */
  gate: () => number;
  send: (wav: Uint8Array<ArrayBuffer>, signal: AbortSignal) => Promise<HumSong[] | Problem>;
  /** Finds the song on YouTube. */
  find: (song: HumSong) => Promise<Track | Problem>;
  /** Pauses the music. True when it was playing. */
  hold: () => boolean;
  resume: () => void;
  /** Whether the person read where the recording goes, and that they did now. */
  told: () => boolean;
  tell: () => void;
  /** Shows a message outside the panel. */
  notify: (text: string) => void;
};

const NOT_HEARD: Problem = { text: "Nothing heard.", tip: "Hum a little louder or closer, or raise the mic sensitivity in Settings." };
const NO_MATCH: Problem = { text: "No match found.", tip: "Hum a longer part of the melody, or sing the words." };
const NO_ANSWER: Problem = { text: "The search took too long.", tip: "Check your connection and try again." };
const IN_USE: Problem = { text: "The microphone is in use.", tip: "Stop the other recording first." };

function micProblem(err: unknown): Problem {
  const name = (err as { name?: unknown } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError")
    return { text: "Jubeline may not use the microphone.", tip: "Allow it in your browser or system settings." };
  return { text: "The microphone didn’t start.", tip: "Check that it is connected, or pick another one in Settings." };
}

export function makeHum(d: HumDeps) {
  let state: HumState = { at: "off" };
  const watchers = new Set<() => void>();
  const meters = new Set<(level: number) => void>();
  /** A new search or a cancel makes everything still on its way count for nothing. */
  let turn = 0;
  let mic: { stop: () => void } | null = null;
  let free: (() => void) | null = null;
  let parts: Int16Array[] = [];
  let heard = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | null = null;
  /** The microphone is open or opening. */
  let open = false;
  /** This search paused the music, and has not given it back yet. */
  let held = false;
  let hidden = false;

  function set(next: HumState) {
    state = next;
    watchers.forEach((w) => w());
  }

  /** Not while the window is hidden: YouTube does not allow playing from a player that is not on screen. */
  function giveBack() {
    if (!held || hidden || open) return;
    held = false;
    d.resume();
  }

  function closeMic() {
    clearTimeout(timer);
    mic?.stop();
    mic = null;
    free?.();
    free = null;
    open = false;
    giveBack();
  }

  async function listen() {
    free = d.claim();
    if (!free) return set({ at: "problem", ...IN_USE });
    const mine = ++turn;
    open = true;
    // A song that this search paused before may not have come back yet.
    held = d.hold() || held;
    parts = [];
    heard = 0;
    d.notify("");
    set({ at: "opening" });
    try {
      const opened = await d.mic((pcm, level) => mine === turn && take(pcm, level));
      if (mine !== turn) return opened.stop();
      mic = opened;
    } catch (err) {
      if (mine !== turn) return;
      closeMic();
      return set({ at: "problem", ...micProblem(err) });
    }
    if (hidden) return cancel();
    timer = setTimeout(() => void look(), STUCK_MS);
  }

  function take(pcm: ArrayBuffer, level: number) {
    if (!open) return;
    parts.push(new Int16Array(pcm));
    if (level > d.gate()) heard++;
    meters.forEach((show) => show(level));
    const left = MAX_SECONDS - Math.floor(parts.length / PER_SECOND);
    const enough = parts.length >= MIN_SECONDS * PER_SECOND;
    if (state.at !== "listening" || state.left !== left || state.enough !== enough) set({ at: "listening", left, enough });
    if (mic && parts.length >= MAX_SECONDS * PER_SECOND) void look();
  }

  async function look() {
    const mine = ++turn;
    const wav = heard < HEARD || parts.length < MIN_SECONDS * PER_SECOND ? null : toWav(parts);
    parts = [];
    closeMic();
    if (!wav) return set({ at: "problem", ...NOT_HEARD });
    set({ at: "looking" });
    const asked = new AbortController();
    request = asked;
    const late = setTimeout(() => asked.abort(), SEND_MS);
    const got = await d.send(wav, asked.signal).catch(() => NO_ANSWER);
    clearTimeout(late);
    if (mine !== turn) return;
    request = null;
    if (!Array.isArray(got)) set({ at: "problem", text: got.text, tip: got.tip });
    else if (!got.length) set({ at: "problem", ...NO_MATCH });
    else set({ at: "found", songs: got, picking: -1 });
  }

  function cancel() {
    turn++;
    request?.abort();
    request = null;
    parts = [];
    closeMic();
    if (state.at !== "off") set({ at: "off" });
  }

  const busy = () => open || state.at === "looking";

  return {
    get: () => state,
    subscribe(tell: () => void) {
      watchers.add(tell);
      return () => void watchers.delete(tell);
    },
    /** Follows the loudness, ten times a second. Outside the state, so that nothing is rendered for it. */
    meter(show: (level: number) => void) {
      meters.add(show);
      return () => void meters.delete(show);
    },

    /** The hum button and Try again. The first time it only says where the recording goes. */
    start() {
      if (busy()) return;
      if (d.told()) void listen();
      else set({ at: "ready" });
    },
    /** Start humming, under that text. */
    agree() {
      if (busy()) return;
      d.tell();
      void listen();
    },
    /** Search now. */
    enough() {
      if (state.at === "listening" && state.enough && mic) void look();
    },
    cancel,
    /** The Search page went out of sight. Songs that were found stay for later. */
    leave() {
      if (busy()) cancel();
    },
    /** The window was hidden or came back. */
    seen(yes: boolean) {
      hidden = !yes;
      if (hidden && mic) cancel();
      giveBack();
    },
    /** Music began to play. True when it has to wait until the microphone is closed. */
    mustWait() {
      if (!open) return false;
      held = true;
      return true;
    },
    /** The music stays paused, also after the microphone is closed. */
    forget: () => void (held = false),
    /** The player is gone, so there is nothing to give back. */
    dispose() {
      held = false;
      cancel();
    },

    /** Finds one of the songs on YouTube and hands it on. Only the first press for each song asks the server. */
    async pick(i: number, then: (track: Track) => void) {
      if (state.at !== "found" || state.picking >= 0) return;
      const { songs } = state;
      const song = songs[i];
      if (!song) return;
      if (song.track) return then(song.track);
      const mine = turn;
      set({ at: "found", songs, picking: i });
      d.notify("");
      const got = await d.find(song).catch((): Problem => ({ text: "You look offline. Try again." }));
      const track = "id" in got ? got : undefined;
      if (mine === turn) set({ at: "found", songs: track ? songs.map((s) => (s === song ? { ...s, track } : s)) : songs, picking: -1 });
      if ("id" in got) then(got);
      else d.notify(got.text);
    },
  };
}

export type Hum = ReturnType<typeof makeHum>;

export const MATCH_TEXT: Record<Match, string> = { strong: "Very likely", good: "Likely", maybe: "Maybe" };

/** Reads the server's songs. They came over the network, so each one is checked again. */
export function readSongs(json: unknown): HumSong[] | null {
  const list = (json as { songs?: unknown } | null)?.songs;
  if (!Array.isArray(list)) return null;
  return list.slice(0, 5).flatMap((raw): HumSong[] => {
    const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (typeof s.title !== "string" || !s.title) return [];
    return [
      {
        title: s.title.slice(0, 200),
        artist: typeof s.artist === "string" ? s.artist.slice(0, 200) : "",
        match: s.match === "strong" || s.match === "good" ? s.match : "maybe",
        ...(typeof s.video === "string" && /^[\w-]{11}$/.test(s.video) ? { video: s.video } : {}),
      },
    ];
  });
}

/** What to type into YouTube's search for a song, within the server's 100 characters. */
export const queryOf = (song: HumSong) => `${song.title} ${song.artist}`.trim().slice(0, 100);

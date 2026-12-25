import { hidden, readAnswer } from "./ask.ts";
import type { Offer } from "./manifest.ts";

/** Why something stopped. The apps' native code sends these words (desktop update.rs, Android AppUpdatePlugin). */
const STOPS = ["offline", "failed", "bad", "off", "allow", "blocked", "cancelled"] as const;
type Stop = (typeof STOPS)[number];

/** `ready`: a newer version waits for a press. `confirm`: Android's own question is on screen. */
export type Step = "idle" | "checking" | "latest" | "ready" | "loading" | "confirm" | Exclude<Stop, "cancelled">;

export type State = {
  /** The installed version, "" until it is known. */
  current: string;
  /** The newer version, "" when none is known. */
  next: string;
  /** What is new in it, one point each. */
  notes: string[];
  step: Step;
  percent: number;
  /** The version not to ask about for now: it got a "Not now". */
  closed: string;
};

/** The native side. Every call rejects with one of STOPS, as a string or as an error's message. */
export type Port = {
  current: () => Promise<string>;
  /** The newer version, or null. */
  check: () => Promise<Offer | null>;
  /** Installs what check() found. A success ends the app, so it seldom resolves. */
  install: (tell: (at: number | "confirm") => void) => Promise<void>;
  /** Android only: opens the system page that allows installs. Resolves with whether they are allowed now. */
  allow?: () => Promise<boolean>;
};

type Memory = { get: () => string; set: (answer: string) => void };

function stopOf(err: unknown): Stop {
  const word = typeof err === "string" ? err : (err as Error | null)?.message;
  return STOPS.find((stop) => stop === word) ?? "failed";
}

/**
 * The update as a store for useSyncExternalStore. Its first watcher starts one quiet check: that one only ever
 * reports a newer version, never a problem. Nothing is downloaded or installed until install() is called.
 */
export function updater(port: Port, memory: Memory, clock: () => number = Date.now) {
  const watchers = new Set<() => void>();
  // Read once, as the app opens: a "Not now" never runs out while the app is in use.
  let answer = readAnswer(memory.get());
  let state: State = { current: "", next: "", notes: [], step: "idle", percent: 0, closed: hidden(answer, clock()) };
  let started = false;
  let turn = 0; // a newer check or install makes older ones count for nothing

  function set(patch: Partial<State>) {
    state = { ...state, ...patch };
    watchers.forEach((tell) => tell());
  }

  const busy = () => state.step === "checking" || state.step === "loading";

  async function check(quiet = false) {
    if (busy()) return;
    const mine = ++turn;
    if (!quiet) set({ step: "checking" });
    try {
      const found = await port.check();
      if (mine === turn) {
        if (found) set({ next: found.version, notes: found.notes, step: "ready" });
        else set({ next: "", notes: [], step: quiet ? "idle" : "latest" });
      }
    } catch (err) {
      const stop = stopOf(err);
      if (mine === turn && !quiet) set({ step: stop === "cancelled" ? "failed" : stop });
    }
  }

  async function install() {
    if (busy() || !state.next) return;
    const mine = ++turn;
    set({ step: "loading", percent: 0 });
    try {
      await port.install((at) => {
        if (mine === turn) set(at === "confirm" ? { step: "confirm" } : { percent: at });
      });
    } catch (err) {
      const stop = stopOf(err);
      if (mine === turn) set({ step: stop === "cancelled" ? "ready" : stop });
    }
  }

  async function allow() {
    const ok = await port.allow?.().catch(() => false);
    if (ok && state.step === "allow") set({ step: "ready" });
  }

  return {
    get: () => state,
    check: () => check(),
    install,
    allow,
    /** "Not now": see hidden() in ask.ts. Settings keeps the button. */
    close() {
      answer = { version: state.next, at: clock(), times: answer.version === state.next ? answer.times + 1 : 1 };
      memory.set(JSON.stringify(answer));
      set({ closed: state.next });
    },
    subscribe(tell: () => void) {
      watchers.add(tell);
      if (!started) {
        started = true;
        port.current().then((current) => set({ current }), () => {});
        void check(true);
      }
      return () => void watchers.delete(tell);
    },
  };
}

export type Updater = ReturnType<typeof updater>;
type Run = "check" | "install" | "allow";

/** The words and the button for a state. No button while something runs. */
export function describe({ step, next, percent }: State): { text: string; button?: [name: string, run: Run] } {
  const update: [string, Run] = ["Update to " + next, "install"];
  const again: [string, Run] = ["Try again", next ? "install" : "check"];
  const look: [string, Run] = ["Check for updates", "check"];
  switch (step) {
    case "idle":
      return { text: "", button: look };
    case "checking":
      return { text: "Checking for updates…" };
    case "latest":
      return { text: "Jubeline is up to date.", button: look };
    case "ready":
      return { text: `Jubeline ${next} is ready. The music stops and the app closes while it updates.`, button: update };
    case "loading":
      return { text: percent < 100 ? `Downloading Jubeline ${next}…` : `Installing Jubeline ${next}…` };
    case "confirm":
      return { text: "Answer Android’s question to finish. If you closed it, press Update again.", button: update };
    case "allow":
      return {
        text: "Android needs your OK first. Press Open settings, turn on “Allow from this source” for Jubeline, then come back and press Update.",
        button: ["Open settings", "allow"],
      };
    case "offline":
      return { text: "Couldn’t reach the update. Check your internet connection and try again.", button: again };
    case "bad":
      return {
        text: "This update didn’t pass the safety check, so it was not installed. Your version still works.",
        button: look,
      };
    case "blocked":
      return { text: "Your device blocked the update. Your version still works.", button: again };
    case "off":
      return { text: "This copy can’t update itself. Get new versions from the download page." };
    case "failed":
      return next
        ? { text: "The update wasn’t installed. Your version still works. Check that there is free space and try again.", button: again }
        : { text: "Couldn’t check for updates. Try again later.", button: again };
  }
}

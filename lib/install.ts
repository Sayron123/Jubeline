"use client";

import { useEffect, useSyncExternalStore } from "react";

/** The event Chrome, Edge and Brave fire when the app can be installed. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type State = { prompt: InstallPromptEvent | null; installed: boolean };

let state: State = { prompt: null, installed: false };
let started = false;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac with a touch screen.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** Starts listening once. Safe to call many times. */
export function startInstallCapture() {
  if (started || typeof window === "undefined") return;
  started = true;
  if (isStandalone()) state = { ...state, installed: true };
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    set({ prompt: e as InstallPromptEvent });
  });
  window.addEventListener("appinstalled", () => set({ prompt: null, installed: true }));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export type Install = {
  /** The browser can show its install dialog right now. */
  canPrompt: boolean;
  installed: boolean;
  ios: boolean;
  /** Opens the install dialog. Returns false when the browser has none to show. */
  install: () => Promise<boolean>;
};

export function useInstall(): Install {
  useEffect(() => startInstallCapture(), []);
  const s = useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
  const install = async () => {
    const p = state.prompt;
    if (!p) return false;
    await p.prompt();
    const choice = await p.userChoice;
    set({ prompt: null, installed: choice.outcome === "accepted" ? true : state.installed });
    return true;
  };
  return { canPrompt: s.prompt !== null, installed: s.installed, ios: isIos(), install };
}

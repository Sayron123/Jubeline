"use client";

import { useSyncExternalStore } from "react";
import { desktop } from "@/features/dev/bridge";
import { deviceOf } from "@/shared/lib/device";
import { isLite, isPhoneLayout, type Screen } from "@/shared/lib/phone";
import { inApp } from "@/shared/lib/site";

const NARROW = "(max-width: 749px)";

function watch(update: () => void) {
  const media = matchMedia(NARROW);
  media.addEventListener("change", update);
  // Sent when the floating window opens and closes (features/player/hooks/float.ts).
  window.addEventListener("jubeline-hidden", update);
  return () => {
    media.removeEventListener("change", update);
    window.removeEventListener("jubeline-hidden", update);
  };
}

let handheld: boolean | undefined;

function read(): Screen {
  const pc = desktop();
  handheld ??= deviceOf(navigator.userAgent, navigator.maxTouchPoints, pc ? "desktop" : inApp ? "mobile" : null).phone;
  return { narrow: matchMedia(NARROW).matches, desktop: pc, handheld, side: Math.min(screen.width, screen.height) };
}

const no = () => false;

let layout = false;
/** The Android app's floating window is narrow, and the page behind its video keeps the layout it had. */
function phoneLayout() {
  if (!document.documentElement.hasAttribute("data-float")) layout = isPhoneLayout(read());
  return layout;
}

/** Whether the player uses the phone layout. False on the server, which never renders the player itself. */
export const usePhone = () => useSyncExternalStore(watch, phoneLayout, no);

/** Whether to leave out what needs a mouse or a keyboard: in the phone layout, and in the phone app on any screen. */
export const useTouchOnly = () => usePhone() || (inApp && !desktop());

/** Whether effects that are heavy to draw stay off. True on phones and tablets. See `data-lite` in styles/glass.css. */
export const useLite = () => useSyncExternalStore(watch, () => isLite(read()), no);

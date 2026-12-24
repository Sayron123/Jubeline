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
  return () => media.removeEventListener("change", update);
}

let handheld: boolean | undefined;

function read(): Screen {
  const pc = desktop();
  handheld ??= deviceOf(navigator.userAgent, navigator.maxTouchPoints, pc ? "desktop" : inApp ? "mobile" : null).phone;
  return { narrow: matchMedia(NARROW).matches, desktop: pc, handheld, side: Math.min(screen.width, screen.height) };
}

const no = () => false;

/** Whether the player uses the phone layout. False on the server, which never renders the player itself. */
export const usePhone = () => useSyncExternalStore(watch, () => isPhoneLayout(read()), no);

/** Whether effects that are heavy to draw stay off. True on phones and tablets. See `data-lite` in styles/glass.css. */
export const useLite = () => useSyncExternalStore(watch, () => isLite(read()), no);

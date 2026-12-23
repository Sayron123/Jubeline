import { desktop } from "@/features/dev/bridge";
import { deviceOf, type Device } from "@/shared/lib/device";
import { inApp } from "@/shared/lib/site";

const KEY = "jubeline:device";
let me: (Device & { dev: string }) | undefined;

const made = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, "0")).join("");

/** A random id for this install, so a phone knows a PC again after a reload. It holds nothing about the person. */
function installId(): string {
  try {
    const old = localStorage.getItem(KEY);
    if (old && /^[a-f0-9]{16}$/.test(old)) return old;
    const id = made();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return made();
  }
}

/** Whether this is a phone or a PC, and what it is called on the remote channel. Browser only. */
export function thisDevice() {
  return (me ??= { ...deviceOf(navigator.userAgent, navigator.maxTouchPoints, desktop() ? "desktop" : inApp ? "mobile" : null), dev: installId() });
}

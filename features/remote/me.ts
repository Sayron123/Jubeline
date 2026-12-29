import { desktop } from "@/features/dev/bridge";
import { deviceOf, type Device } from "@/shared/lib/device";
import { inApp } from "@/shared/lib/site";
import { installAddress } from "./address";

type Me = Device & { dev: string };
let me: Me | undefined;

export const address = installAddress(() => localStorage);

/** Whether this is a phone or a PC, and what it is called on the remote channel. Browser only. */
export function thisDevice(): Me {
  const dev = address.get();
  if (me?.dev === dev) return me;
  const device = me ?? deviceOf(navigator.userAgent, navigator.maxTouchPoints, desktop() ? "desktop" : inApp ? "mobile" : null);
  return (me = { ...device, dev });
}

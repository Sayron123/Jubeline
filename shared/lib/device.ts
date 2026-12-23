export type Device = {
  /** A phone or tablet: it scans and controls PCs, and is never listed as one. Otherwise it is a PC, which shows the code. */
  phone: boolean;
  /** Short name for lists. Says the kind of device only, never its owner or its network name. */
  name: string;
};

export type Os = "iPhone" | "iPad" | "Android" | "Chromebook" | "Windows" | "Mac" | "Linux";

const OS: [RegExp, Os][] = [
  [/iPhone|iPod/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/CrOS/, "Chromebook"],
  [/Windows/, "Windows"],
  [/Mac OS X|Macintosh/, "Mac"],
  [/Linux/, "Linux"],
];
const BROWSER: [RegExp, string][] = [
  [/Edg/, "Edge"],
  [/OPR\//, "Opera"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];
const find = <T,>(list: [RegExp, T][], ua: string) => list.find(([sign]) => sign.test(ua))?.[1];

/**
 * The system a browser runs on, or undefined. The one place that reads it from the user agent. The sign-in page
 * in features/auth/handoff.ts has its own, stricter check on purpose.
 *
 * @param touch - navigator.maxTouchPoints. An iPad says it is a Mac, but reports touch.
 */
export function osOf(ua: string, touch: number): Os | undefined {
  const os = find(OS, ua);
  return os === "Mac" && touch > 1 ? "iPad" : os;
}

/**
 * Whether this is a phone or a PC, and what to call it. The apps know for certain. In a browser it is read from the
 * system, so an Android tablet that asks for desktop sites counts as a PC: it says it is a Linux computer.
 *
 * In the browser, use thisDevice() in features/remote/me.ts.
 *
 * @param touch - navigator.maxTouchPoints
 * @param app - which of our apps this is, or null for the website
 */
export function deviceOf(ua: string, touch: number, app: "desktop" | "mobile" | null): Device {
  const os = osOf(ua, touch);
  if (app) return { phone: app === "mobile", name: os ? os + " app" : "Jubeline app" };
  const browser = find(BROWSER, ua) ?? "Browser";
  return { phone: os === "iPhone" || os === "iPad" || os === "Android", name: os ? `${browser} on ${os}` : browser };
}

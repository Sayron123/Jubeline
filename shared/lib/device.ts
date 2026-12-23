export type Device = {
  /** Someone holds it: it controls PCs and is never listed as one. */
  phone: boolean;
  /** Short name for lists. Says the kind of device only, never its owner or its network name. */
  name: string;
};

const OS: [RegExp, string][] = [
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
const find = (list: [RegExp, string][], ua: string) => list.find(([sign]) => sign.test(ua))?.[1];

/**
 * What kind of device this is, from its browser's user agent.
 *
 * @param app - which of our apps this is, or null for the website
 */
export function deviceOf(ua: string, app: "desktop" | "mobile" | null): Device {
  const os = find(OS, ua);
  if (app) return { phone: app === "mobile", name: os ? os + " app" : "Jubeline app" };
  const browser = find(BROWSER, ua) ?? "Browser";
  // Android tablets leave out "Mobile".
  return { phone: /iPhone|iPod|Android.*Mobile/.test(ua), name: os ? `${browser} on ${os}` : browser };
}

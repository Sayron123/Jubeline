import { osOf, type Os } from "@/shared/lib/device";
import { desktop } from "./bridge";

const NAMES: Partial<Record<Os, string>> = { iPhone: "iOS", iPad: "iOS", Mac: "macOS", Chromebook: "ChromeOS" };

export function info() {
  const ua = navigator.userAgent;
  const os = osOf(ua, navigator.maxTouchPoints);
  const platform = os ? (NAMES[os] ?? os) : "Unknown";
  const name = desktop()
    ? "Jubeline desktop"
    : /Edg/.test(ua)
      ? "Edge"
      : /Firefox|FxiOS/.test(ua)
        ? "Firefox"
        : /Chrome|CriOS/.test(ua)
          ? "Chrome"
          : /Safari/.test(ua)
            ? "Safari"
            : "Web browser";
  return { name, platform };
}

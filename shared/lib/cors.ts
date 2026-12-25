/** Where the bundled apps load from. The website is same-origin and needs no entry. */
export const APP_ORIGINS = [
  "https://tauri.localhost", // Windows
  "tauri://localhost", // macOS
  "https://localhost", // Android
  "capacitor://localhost", // iOS
];

/**
 * False when a browser says that a page of another website sent this request. Its visitors would use up our shared limits.
 * Requests that name no page pass: they don't come from a browser, or from a very old one. The limits hold those back.
 */
export function fromUs(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (origin && APP_ORIGINS.includes(origin)) return true;
  const site = headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none"; // "none": typed into the address bar
  // Browsers leave that header out on plain http, as when somebody hosts Jubeline at home.
  if (!origin) return true;
  const host = URL.parse(origin)?.host;
  return host !== undefined && (host === headers.get("host") || host === headers.get("x-forwarded-host"));
}

/** CORS headers for an API response. Origins that are not ours get no permission, only the cache hint. */
export function cors(origin: string | null): Record<string, string> {
  if (!origin || !APP_ORIGINS.includes(origin)) return { Vary: "Origin" };
  return {
    Vary: "Origin",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, DELETE",
    // Nothing reads x-youtube-key. Apps up to 0.6.0 still send it, and without this their searches would be blocked.
    "Access-Control-Allow-Headers": "authorization, content-type, x-youtube-key, x-gemini-key, x-confirm-delete",
    "Access-Control-Max-Age": "7200",
  };
}

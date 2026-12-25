/** Where the bundled apps load from. The website is same-origin and needs no entry. */
export const APP_ORIGINS = [
  "https://tauri.localhost", // Windows
  "tauri://localhost", // macOS
  "https://localhost", // Android
  "capacitor://localhost", // iOS
];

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

/**
 * The hosted origin the bundled desktop and mobile apps talk to, set when the app is built (spa/vite.config.ts).
 * Empty on the website, which uses its own origin.
 */
export const SITE = process.env.APP_SITE ?? "";
export const inApp = SITE !== "";

/** Full address of a page on the hosted site. Browser only. */
export const siteUrl = (path: string) => (SITE || window.location.origin) + path;

/** Calls one of our API routes, from the website or from a bundled app. `path` starts with "/api/". */
export const api = (path: string, init?: RequestInit) => fetch(SITE + path, { ...init, redirect: "error" });

/** Whether API calls travel over HTTPS. In the apps the page itself can be tauri:// or capacitor://. */
export const encrypted = () => siteUrl("").startsWith("https:");

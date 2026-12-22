/** Where a link inside the Docs, Privacy or Terms pop-up should go. */
export type Where =
  | { to: "docs"; guide: string }
  | { to: "privacy" | "terms"; hash: string }
  | { to: "player" }
  | { to: "settings" }
  | { to: "account" }
  | { to: "out"; url: string };

/**
 * Decides what a link in the pop-up does, so the player is never left and the music keeps playing.
 *
 * @param href the link as written, such as "/docs/keys" or "https://example.com"
 * @param site origin of the hosted site, which relative links belong to
 * @returns where it goes, or null when the browser should handle it (mailto:, an unreadable address)
 */
export function where(href: string, site: string): Where | null {
  let url: URL;
  try {
    url = new URL(href, site);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.origin !== new URL(site).origin) return { to: "out", url: url.href };

  const path = url.pathname.replace(/(.)\/$/, "$1");
  const hash = url.hash.slice(1);
  if (path === "/docs" || path.startsWith("/docs/")) return { to: "docs", guide: path };
  if (path === "/privacy") return { to: "privacy", hash };
  if (path === "/terms") return { to: "terms", hash };
  if (path === "/player" || path === "/") return { to: "player" };
  if (path === "/settings") return { to: "settings" };
  // Signing in and pairing a phone happen in the app itself, in the player's Account tab, not on the website.
  if (path === "/login" || path === "/remote") return { to: "account" };
  return { to: "out", url: url.href };
}

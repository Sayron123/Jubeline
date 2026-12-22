const routes = ["/player", "/login", "/settings", "/remote"];

/**
 * Finds the app screen for a link written for the website.
 *
 * @returns the path to open inside the app, or null when the page only exists on the hosted site.
 * "/" is the marketing site on the web, so in the app it means the player.
 */
export function screenFor(href: string): string | null {
  const path = href.split(/[?#]/)[0].replace(/(.)\/$/, "$1");
  if (path === "/" || path === "/index.html") return "/player";
  return routes.includes(path) ? path : null;
}

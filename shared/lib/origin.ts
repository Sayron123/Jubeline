/**
 * Reads APP_URL for the desktop and mobile builds.
 *
 * @param raw - the variable as pasted, may have spaces or a newline around it
 * @param dev - also allow http://localhost, to run the app against a local server
 * @returns the bare origin, without a trailing slash
 * @throws when it is anything but one plain origin
 */
export function siteOrigin(raw: string | undefined, dev = false): string {
  const url = raw?.trim() ?? "";
  const ok = /^https:\/\/[\w.-]+(:\d+)?\/?$/i.test(url) || (dev && /^http:\/\/localhost(:\d+)?\/?$/i.test(url));
  if (!ok || !URL.canParse(url)) throw new Error("APP_URL must be a single HTTPS origin.");
  return new URL(url).origin;
}

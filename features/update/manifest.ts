/** What Android needs from latest.json, which desktop/manifest.mjs writes for each release. */
export type Newest = { version: string; code: number };

/**
 * Reads latest.json for the Android app.
 *
 * @param text - the file as downloaded.
 * @returns the newest Android version, or null when that release has no Android app.
 * @throws when the file is not a valid manifest.
 */
export function readManifest(text: string): Newest | null {
  const { version, android } = JSON.parse(text) ?? {};
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Invalid manifest");
  if (android === undefined) return null;
  const code = android?.code;
  if (!Number.isSafeInteger(code) || code < 1) throw new Error("Invalid manifest");
  return { version, code };
}

/**
 * The version to offer, or null when the installed one is current. Compares Android's version codes, because
 * those decide whether Android accepts the update. On desktop the updater plugin compares the versions itself.
 */
export function offer(text: string, installed: number): string | null {
  const newest = readManifest(text);
  return newest && newest.code > installed ? newest.version : null;
}

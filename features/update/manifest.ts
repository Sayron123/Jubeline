/** What Android needs from latest.json, which desktop/manifest.mjs writes for each release. */
export type Newest = { version: string; code: number; notes: string[] };
/** A version to offer, and what is new in it. */
export type Offer = { version: string; notes: string[] };

/** Reads the "what is new" list, one point per line. It is shown as plain text. A release without one gives none. */
export function readNotes(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  const points = raw.split("\n").map((line) => line.replace(/^\s*[-*]\s+/, "").trim().slice(0, 160));
  return points.filter(Boolean).slice(0, 6);
}

/**
 * Reads latest.json for the Android app.
 *
 * @param text - the file as downloaded.
 * @returns the newest Android version, or null when that release has no Android app.
 * @throws when the file is not a valid manifest.
 */
export function readManifest(text: string): Newest | null {
  const { version, android, notes } = JSON.parse(text) ?? {};
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Invalid manifest");
  if (android === undefined) return null;
  const code = android?.code;
  if (!Number.isSafeInteger(code) || code < 1) throw new Error("Invalid manifest");
  return { version, code, notes: readNotes(notes) };
}

/**
 * The version to offer, or null when the installed one is current. Compares Android's version codes, because
 * those decide whether Android accepts the update. On desktop the updater plugin compares the versions itself.
 */
export function offer(text: string, installed: number): Offer | null {
  const newest = readManifest(text);
  return newest && newest.code > installed ? { version: newest.version, notes: newest.notes } : null;
}

/**
 * The one rule for what an API key may look like, used by the settings form, the key store
 * (`keys.ts`) and the server (`personal.ts`). The desktop app repeats it in
 * `desktop/src-tauri/src/keys.rs`: change both together.
 *
 * 10 to 256 letters, digits, underscores, hyphens or dots. The dot is there because Google AI Studio
 * now also issues keys that start with `AQ.`. Nothing else is allowed, so a key can never hold a
 * space, a line break or a slash, and is always safe to send in a request header.
 *
 * `\w` is ASCII only here (there is no `u` flag), and `$` does not match before a final line break.
 */
const FORMAT = /^[\w.-]{10,256}$/;

export const KEY_HELP = "Enter 10 to 256 letters, numbers, dots, underscores or hyphens.";

export function validKey(key: string): boolean {
  return FORMAT.test(key);
}

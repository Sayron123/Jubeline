/**
 * The link that hands a finished sign-in to the desktop app. It must match the scheme in
 * desktop/src-tauri/tauri.conf.json.
 *
 * Never add it to Supabase's Redirect URLs. Nobody can prove they own such a scheme, so a malicious phone
 * app could then sign people in under Jubeline's name and receive their session. Supabase goes to RETURN.
 */
export const CALLBACK = "com.sayron123.jubeline://login-callback";

/**
 * The address of the hosted site that a sign-in from an app ends at. Supabase must allow it + "/*".
 * On a computer its page passes the answer on to the app (handoff.ts). On Android the app gets the address itself,
 * because the site vouches for it in public/.well-known/assetlinks.json (SignInPlugin.java).
 */
export const RETURN = "/auth/return";

export type Answer = { code: string } | { problem: string };

/**
 * Reads the link that ends one sign-in. Any app or web page can open such a link, so its text is never
 * shown, and nothing but the code or the error is taken from it.
 *
 * @param id - the id that was put in this sign-in's callback address, never empty
 * @param base - where answers arrive on this device
 * @returns null when the link is not an answer to that sign-in
 */
export function readCallback(link: string, id: string, base = CALLBACK): Answer | null {
  const [address] = link.split(/[?#]/);
  if (address !== `${base}/${id}`) return null;
  const params = new URLSearchParams(link.slice(address.length).split("#")[0]);
  const error = params.get("error_code") || params.get("error");
  if (error) return { problem: explain(error) };
  const code = params.get("code");
  return code ? { code } : null;
}

/**
 * An address without a sign-in answer that nothing here can use, such as one for a sign-in another app started.
 *
 * @returns null when there is nothing to remove
 */
export function withoutAnswer(address: string): string | null {
  const url = new URL(address);
  const tokens = new URLSearchParams(url.hash.slice(1)).has("access_token");
  if (!tokens && !url.searchParams.has("code")) return null;
  url.searchParams.delete("code");
  if (tokens) url.hash = "";
  return url.href;
}

/** The error a web address brings back from a sign-in or an email link, or "". Anyone can write such a link, so its text is never read. */
export function errorIn(address: string): string {
  const url = new URL(address);
  const hash = new URLSearchParams(url.hash.slice(1));
  const read = (name: string) => url.searchParams.get(name) || hash.get(name);
  const error = read("error_code") || read("error");
  return error || read("error_description") ? explain(error ?? undefined) : "";
}

/** The same address without that error. */
export function withoutError(address: string): string {
  const url = new URL(address);
  for (const name of ["error", "error_code", "error_description"]) url.searchParams.delete(name);
  url.hash = "";
  return url.pathname + url.search;
}

export const EXPIRED = "That sign-in expired. Try again.";

/** Plain words for an error code from the provider or from Supabase. */
export function explain(error: string | undefined): string {
  if (error === "access_denied") return "Sign-in was cancelled in the browser.";
  if (error === "flow_state_expired" || error === "flow_state_not_found" || error === "bad_oauth_state") return EXPIRED;
  if (error === "otp_expired") return "That link ran out or was already used. Ask for a new one.";
  if (error === "signup_disabled") return "New accounts are turned off right now.";
  return "Sign-in did not work. Try again.";
}

/**
 * Where the browser hands a finished sign-in back to the desktop and mobile apps. The same link works on
 * every platform and must match the scheme in desktop/src-tauri/tauri.conf.json, AndroidManifest.xml and
 * Info.plist, and the entry in Supabase's Redirect URLs (`CALLBACK` + "/*").
 *
 * Known limit: nobody can prove they own such a scheme, so a malicious phone app can start a sign-in in
 * Jubeline's name and receive its answer. Only verified https links (App Links, Universal Links) stop that.
 */
export const CALLBACK = "com.sayron123.jubeline://login-callback";

export type Answer = { code: string } | { problem: string };

/**
 * Reads the link that ends one sign-in. Any app or web page can open such a link, so its text is never
 * shown, and nothing but the code or the error is taken from it.
 *
 * @param id - the id that was put in this sign-in's callback address, never empty
 * @returns null when the link is not an answer to that sign-in
 */
export function readCallback(link: string, id: string): Answer | null {
  const [address] = link.split(/[?#]/);
  if (address !== `${CALLBACK}/${id}`) return null;
  const params = new URLSearchParams(link.slice(address.length).split("#")[0]);
  const error = params.get("error_code") || params.get("error");
  if (error) return { problem: explain(error) };
  const code = params.get("code");
  return code ? { code } : null;
}

export const EXPIRED = "That sign-in expired. Try again.";

/** Plain words for an error code from the provider or from Supabase. */
export function explain(error: string | undefined): string {
  if (error === "access_denied") return "Sign-in was cancelled in the browser.";
  if (error === "flow_state_expired" || error === "flow_state_not_found" || error === "bad_oauth_state") return EXPIRED;
  if (error === "signup_disabled") return "New accounts are turned off right now.";
  return "Sign-in did not work. Try again.";
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { cancelSignIn, receiveLink, signInNow } from "./flow.ts";

/** What SignInPlugin.java says when the browser is done. */
type Heard = { link?: string; end?: "closed" | "unproven" };

export const UNPROVEN = "Your phone could not check that this app is Jubeline. Check your connection and try again, or use an email and password.";

/**
 * Takes the answer to a sign-in from the Android app.
 *
 * @param back - the hosted site's RETURN address, where Android's links arrive
 */
export async function hearPhone(sb: SupabaseClient, back: string, { link, end }: Heard) {
  if (link) await receiveLink(sb, link, back);
  else if (signInNow().step === "waiting") cancelSignIn(end === "unproven" ? UNPROVEN : "");
}

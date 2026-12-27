import { useSyncExternalStore } from "react";
import type { Auth } from "@/features/auth/auth";
import { getSupabase } from "@/features/auth/supabase";
import { makeSteps, stepFor, type Step } from "./steps";

const steps = makeSteps(() => localStorage);

/** Also hears another tab, and a sign-in: that ends the steps for good, or signing out would bring the last one back. */
function subscribe(tell: () => void) {
  const stop = steps.subscribe(tell);
  window.addEventListener("storage", tell);
  const auth = getSupabase()?.auth.onAuthStateChange((event, session) => {
    const saved = steps.get();
    const signedIn = !!session && !session.user.is_anonymous;
    if (saved && !stepFor(saved, { signedIn, configured: true, recovering: event === "PASSWORD_RECOVERY" })) steps.go(null);
  });
  return () => {
    stop();
    window.removeEventListener("storage", tell);
    auth?.data.subscription.unsubscribe();
  };
}

const whoIs = (auth: Auth) => ({ signedIn: !!auth.usr, configured: auth.configured, recovering: auth.recovering });

/** For somebody who agrees for the first time. */
export const begin = () => steps.go("kinds");
export const kindsDone = (auth: Auth) => steps.go(stepFor("sign-in", whoIs(auth)));
export const finish = () => steps.go(null);

/** The step a new person is at. Null for everybody else, on the server and while the website hydrates. */
export const useStep = (auth: Auth): Step | null => stepFor(useSyncExternalStore(subscribe, steps.get, () => null), whoIs(auth));

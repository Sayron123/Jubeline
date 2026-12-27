"use client";

import { useCallback, useSyncExternalStore } from "react";
import Brand from "@/shared/ui/brand";
import { Link, Redirect } from "@/shared/nav";
import { useAuth } from "./auth";
import InstallButton from "@/features/install/btn";
import { cancelSwitch, choosing, finishSwitch, onSwitch, readMark } from "@/features/settings/switch";
import { getSupabase } from "./supabase";
import SignInForm, { NewPasswordForm } from "./form";

export default function LoginScreen() {
  const auth = useAuth();
  const mark = useSyncExternalStore(onSwitch, readMark, () => null);
  const id = auth.usr?.id;
  // The mark alone decides until the session is known, so the heading doesn't change while it loads.
  const switching = !auth.recovering && (auth.ready ? choosing(mark, id ? auth.ses : null) : !!mark);

  /** Runs once the new account is signed in, before the player opens. */
  const finish = useCallback(() => {
    const old = id && finishSwitch(id);
    // Signing in replaced the old session here. This ends it on the server too, which can fail harmlessly.
    if (old) void getSupabase()?.auth.admin.signOut(old, "local").catch(() => {});
    return () => {}; // without a cleanup React calls this again on unmount
  }, [id]);

  /** Also drops a sign-in still open in the browser, so finishing it there can't switch accounts later. */
  const cancel = () => {
    auth.cancelBrowser();
    cancelSwitch();
  };

  return (
    <main className="app login">
      <header className="top">
        <Link href="/"><Brand /></Link>
        <p>Music remote</p>
      </header>
      <section className="side login-card" aria-label={switching ? "Switch account" : "Sign in"}>
        <h2 className="r-h">{switching ? "Switch account" : "Sign in"}</h2>
        {auth.recovering && <NewPasswordForm auth={auth} />}
        {!auth.configured ? (
          <p className="notice">Login is off: Supabase is not set up yet. Playlists stay on this device.</p>
        ) : auth.usr && !auth.recovering && !switching ? (
          <p className="hint">
            Signed in. Opening the player…
            {mark && <i hidden ref={finish} />}
            <Redirect to="/player" />
          </p>
        ) : (
          <>
            <p className="hint">
              {switching ? (
                <>
                  You’re signed in{auth.usr?.email && <> as <strong>{auth.usr.email}</strong></>}. You stay signed in
                  until you sign in to another account.
                </>
              ) : (
                "Sync playlists, likes, followed artists and history across devices and use the phone remote."
              )}
            </p>
            <SignInForm auth={auth} />
          </>
        )}
        <div className="row wrap">
          {switching ? (
            <button type="button" className="btn" onClick={cancel} disabled={auth.browser.step === "finishing"}>
              Cancel
            </button>
          ) : (
            <>
              <Link href="/player" className="btn">
                Continue without signing in
              </Link>
              <InstallButton />
            </>
          )}
        </div>
      <small><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></small></section>
    </main>
  );
}

"use client";

import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "./supabase";

export type Auth = {
  /** false until the saved session has been read */
  ready: boolean;
  configured: boolean;
  session: Session | null;
  /** Signed in with Google (not an anonymous guest). */
  user: { id: string; email: string } | null;
  signInWithGoogle: () => Promise<string | null>;
  signOut: () => Promise<void>;
};

export function useAuth(): Auth {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const sb = typeof window === "undefined" ? null : getSupabase();

  useEffect(() => {
    if (!sb) {
      setReady(true);
      return;
    }
    let live = true;
    sb.auth
      .getSession()
      .then(({ data }) => {
        if (live) setSession(data.session);
      })
      .catch(() => {})
      .finally(() => live && setReady(true));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, [sb]);

  const signInWithGoogle = useCallback(async () => {
    if (!sb) return "Login is not set up yet.";
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin + window.location.pathname } });
    return error ? error.message : null;
  }, [sb]);

  const signOut = useCallback(async () => {
    await sb?.auth.signOut();
  }, [sb]);

  const u = session?.user;
  const user = u && !u.is_anonymous ? { id: u.id, email: u.email ?? "" } : null;
  return { ready, configured: sb !== null || Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL), session, user, signInWithGoogle, signOut };
}

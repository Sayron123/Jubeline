"use client";

import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "./supabase";

export type Auth = {
  /** false until the saved session has been read */
  ready: boolean;
  configured: boolean;
  session: Session | null;
  /** Signed in with an account (not an anonymous guest). */
  user: { id: string; email: string } | null;
  /** true after the user opened a password reset link */
  recovering: boolean;
  signInWithGoogle: () => Promise<string | null>;
  signInWithGitHub: () => Promise<string | null>;
  /** Each returns { error } or { notice } text for the user. */
  signUpWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
};

export type AuthResult = { error?: string; notice?: string };

export const MIN_PASSWORD = 8;

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "Wrong email or password.";
  if (m.includes("email not confirmed")) return "Confirm your email first: check your inbox for the link.";
  if (m.includes("already registered")) return "That email already has an account. Sign in instead.";
  if (m.includes("rate limit")) return "Too many emails sent. Wait a while and try again.";
  return message;
}

export function useAuth(): Auth {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [recovering, setRecovering] = useState(false);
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
    const { data } = sb.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") setRecovering(false);
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, [sb]);

  const signInWithProvider = useCallback(
    async (provider: "google" | "github") => {
      if (!sb) return "Login is not set up yet.";
      const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin + (window.location.pathname === "/login" ? "" : window.location.pathname) } });
      return error ? error.message : null;
    },
    [sb],
  );
  const signInWithGoogle = useCallback(() => signInWithProvider("google"), [signInWithProvider]);
  const signInWithGitHub = useCallback(() => signInWithProvider("github"), [signInWithProvider]);

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!sb) return { error: "Login is not set up yet." };
      if (password.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters for the password.` };
      const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } });
      if (error) return { error: friendly(error.message) };
      // Supabase hides whether an address is taken: an existing account comes back with no identities.
      if (data.user && (data.user.identities?.length ?? 1) === 0) return { error: "That email already has an account. Sign in instead." };
      return data.session ? {} : { notice: "Check your email and tap the link to confirm, then sign in." };
    },
    [sb],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!sb) return { error: "Login is not set up yet." };
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      return error ? { error: friendly(error.message) } : {};
    },
    [sb],
  );

  const resetPassword = useCallback(
    async (email: string): Promise<AuthResult> => {
      if (!sb) return { error: "Login is not set up yet." };
      if (!email.trim()) return { error: "Type your email first." };
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      return error ? { error: friendly(error.message) } : { notice: "If that email has an account, a reset link is on its way." };
    },
    [sb],
  );

  const updatePassword = useCallback(
    async (password: string): Promise<AuthResult> => {
      if (!sb) return { error: "Login is not set up yet." };
      if (password.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters for the password.` };
      const { error } = await sb.auth.updateUser({ password });
      if (error) return { error: friendly(error.message) };
      setRecovering(false);
      return { notice: "Password changed." };
    },
    [sb],
  );

  const signOut = useCallback(async () => {
    await sb?.auth.signOut();
  }, [sb]);

  const u = session?.user;
  const user = u && !u.is_anonymous ? { id: u.id, email: u.email ?? "" } : null;
  return {
    ready,
    configured: sb !== null || Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    session,
    user,
    recovering,
    signInWithGoogle,
    signInWithGitHub,
    signUpWithEmail,
    signInWithEmail,
    resetPassword,
    updatePassword,
    signOut,
  };
}

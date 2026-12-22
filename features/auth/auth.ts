"use client";

import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "./supabase";
import { inApp, siteUrl } from "@/shared/lib/site";

export type Auth = {

  ready: boolean;
  configured: boolean;
  ses: Session | null;

  usr: { id: string; email: string } | null;

  recovering: boolean;
  problem: string;
  signInWithGoogle: () => Promise<string | null>;
  signInWithGitHub: () => Promise<string | null>;

  signUpWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
};

export type AuthResult = { err?: string; notice?: string };

export const MIN_PASSWORD = 8;

function friendly(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "Wrong email or password.";
  if (m.includes("email not confirmed")) return "Confirm your email first: check your inbox for the link.";
  if (m.includes("already registered")) return "That email already has an account. Sign in instead.";
  if (m.includes("rate limit")) return "Too many emails sent. Wait a while and try again.";
  return msg;
}

export function useAuth(): Auth {
  const [ready, setReady] = useState(false);
  const [ses, setSes] = useState<Session | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [problem, setProblem] = useState("");
  const sb = typeof window === "undefined" ? null : getSupabase();

  useEffect(() => {
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
    const text = url.searchParams.get("error_description") || hash.get("error_description");
    if (!text) return;
    setProblem(text.replace(/\+/g, " ").slice(0, 200));
    url.searchParams.delete("error");
    url.searchParams.delete("error_code");
    url.searchParams.delete("error_description");
    url.hash = "";
    window.history.replaceState(null, "", url.pathname + url.search);
  }, []);

  useEffect(() => {
    if (!sb) {
      setReady(true);
      return;
    }
    let live = true;
    sb.auth
      .getSession()
      .then(({ data }) => {
        if (live) setSes(data.session);
      })
      .catch(() => {})
      .finally(() => live && setReady(true));
    const { data } = sb.auth.onAuthStateChange((ev, s) => {
      setSes(s);
      if (ev === "PASSWORD_RECOVERY") setRecovering(true);
      if (ev === "SIGNED_OUT") setRecovering(false);
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, [sb]);

  const signInWithProvider = useCallback(
    async (provider: "google" | "github") => {
      if (!sb) return "Login is not set up yet.";
      // The provider sends people back to the hosted site, which would replace the app with the website.
      if (inApp) return "Google and GitHub sign-in is not in the app yet. Use an email and password.";
      const { error: err } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin + window.location.pathname } });
      return err ? err.message : null;
    },
    [sb],
  );
  const signInWithGoogle = useCallback(() => signInWithProvider("google"), [signInWithProvider]);
  const signInWithGitHub = useCallback(() => signInWithProvider("github"), [signInWithProvider]);

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!sb) return { err: "Login is not set up yet." };
      if (password.length < MIN_PASSWORD) return { err: `Use at least ${MIN_PASSWORD} characters for the password.` };
      const { data, error: err } = await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: siteUrl("/login") } });
      if (err) return { err: friendly(err.message) };

      if (data.user && (data.user.identities?.length ?? 1) === 0) return { err: "That email already has an account. Sign in instead." };
      return data.session ? {} : { notice: "Check your email and tap the link to confirm, then sign in." };
    },
    [sb],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!sb) return { err: "Login is not set up yet." };
      const { error: err } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      return err ? { err: friendly(err.message) } : {};
    },
    [sb],
  );

  const resetPassword = useCallback(
    async (email: string): Promise<AuthResult> => {
      if (!sb) return { err: "Login is not set up yet." };
      if (!email.trim()) return { err: "Type your email first." };
      const { error: err } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: siteUrl("/login") });
      return err ? { err: friendly(err.message) } : { notice: "If that email has an account, a reset link is on its way." };
    },
    [sb],
  );

  const updatePassword = useCallback(
    async (password: string): Promise<AuthResult> => {
      if (!sb) return { err: "Login is not set up yet." };
      if (password.length < MIN_PASSWORD) return { err: `Use at least ${MIN_PASSWORD} characters for the password.` };
      const { error: err } = await sb.auth.updateUser({ password });
      if (err) return { err: friendly(err.message) };
      setRecovering(false);
      return { notice: "Password changed." };
    },
    [sb],
  );

  const signOut = useCallback(async () => {
    await sb?.auth.signOut({ scope: "local" });
  }, [sb]);

  const u = ses?.user;
  const usr = u && !u.is_anonymous ? { id: u.id, email: u.email ?? "" } : null;
  return {
    ready,
    configured: sb !== null || Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    ses,
    usr: usr,
    recovering,
    problem,
    signInWithGoogle,
    signInWithGitHub,
    signUpWithEmail,
    signInWithEmail,
    resetPassword,
    updatePassword,
    signOut,
  };
}

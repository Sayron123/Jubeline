"use client";

import Brand from "@/shared/ui/brand";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "./auth";
import InstallButton from "@/features/install/btn";
import SignInForm, { NewPasswordForm } from "./form";

export default function LoginScreen() {
  const auth = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (auth.usr && !auth.recovering) router.replace("/player");
  }, [auth.usr, auth.recovering, router]);

  return (
    <main className="app login">
      <header className="top">
        <Link href="/"><Brand /></Link>
        <p>Music remote</p>
      </header>
      <section className="side login-card" aria-label="Sign in">
        <h2 className="r-h">Sign in</h2>
        {auth.recovering && <NewPasswordForm auth={auth} />}
        {!auth.configured ? (
          <p className="notice">Login is off: Supabase is not set up yet. Playlists stay on this device.</p>
        ) : auth.usr && !auth.recovering ? (
          <p className="hint">Signed in. Opening the player…</p>
        ) : (
          <>
            <p className="hint">Sync playlists, likes and history across devices and use the phone remote.</p>
            <SignInForm auth={auth} />
          </>
        )}
        <div className="row wrap">
          <Link href="/player" className="btn">
            Continue without signing in
          </Link>
          <InstallButton />
        </div>
      <small><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></small></section>
    </main>
  );
}

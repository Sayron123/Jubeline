"use client";

import { useState } from "react";
import { MIN_PASSWORD, type Auth } from "./auth";
import { GitHubLogo, GoogleLogo } from "./logos";

type Props = { auth: Auth; google?: boolean };

export default function SignInForm({ auth, google = true }: Props) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const msg = shown ?? (auth.problem ? { text: "Sign-in problem: " + auth.problem, bad: true } : null);

  const done = (r: { err?: string; notice?: string }) => setMsg(r.err ? { text: r.err, bad: true } : r.notice ? { text: r.notice, bad: false } : null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      done(mode === "in" ? await auth.signInWithEmail(email, password) : await auth.signUpWithEmail(email, password));
    } finally {
      setBusy(false);
    }
  };

  const oauth = async (start: () => Promise<string | null>) => {
    const err = await start();
    if (err) setMsg({ text: err, bad: true });
  };

  const forgot = async () => {
    setBusy(true);
    try {
      done(await auth.resetPassword(email));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel">
      {google && (
        <>
          <button type="button" className="btn solid oauth" onClick={() => oauth(auth.signInWithGoogle)} disabled={!auth.ready}>
            <GoogleLogo />
            Continue with Google
          </button>
          <button type="button" className="btn solid oauth" onClick={() => oauth(auth.signInWithGitHub)} disabled={!auth.ready}>
            <GitHubLogo />
            Continue with GitHub
          </button>
          <p className="hint">or with email</p>
        </>
      )}
      <form onSubmit={submit} className="panel">
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={200} />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            minLength={mode === "up" ? MIN_PASSWORD : undefined}
            required
            maxLength={200}
          />
        </label>
        {mode === "up" && <p className="hint">At least {MIN_PASSWORD} characters.</p>}
        <div className="row wrap">
          <button type="submit" className="btn solid" disabled={busy || !auth.ready}>
            {busy ? "…" : mode === "in" ? "Sign in" : "Create account"}
          </button>
          <button type="button" className="btn" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}>
            {mode === "in" ? "New here? Create account" : "Have an account? Sign in"}
          </button>
          {mode === "in" && (
            <button type="button" className="btn" onClick={forgot} disabled={busy}>
              Forgot password
            </button>
          )}
        </div>
      </form>
      {msg && (
        <p className="notice" role="status" style={msg.bad ? { outline: "2px solid var(--ink)" } : undefined}>
          {msg.text}
        </p>
      )}
    </div>
  );
}

export function NewPasswordForm({ auth }: { auth: Auth }) {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await auth.updatePassword(pw);
    setMsg(r.err ?? r.notice ?? "");
    if (!r.err) setPw("");
  };
  return (
    <form onSubmit={submit} className="panel">
      <label className="field">
        <span>Choose a new password</span>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" minLength={MIN_PASSWORD} required maxLength={200} />
      </label>
      <div className="row">
        <button type="submit" className="btn solid">
          Save password
        </button>
      </div>
      {msg && <p className="notice" role="status">{msg}</p>}
    </form>
  );
}

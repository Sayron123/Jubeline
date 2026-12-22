"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { MIN_PASSWORD, type Auth } from "./auth";
import { GitHubLogo, GoogleLogo } from "./logos";

type Props = { auth: Auth; google?: boolean };

function PasswordInput(props: Omit<React.ComponentProps<"input">, "type">) {
  const [show, setShow] = useState(false);
  return (
    <span className="pw">
      <input {...props} type={show ? "text" : "password"} />
      <button
        type="button"
        className="pw-eye"
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        title={show ? "Hide password" : "Show password"}
        onClick={() => setShow(!show)}
      >
        {show ? <EyeOff aria-hidden size={18} strokeWidth={1.9} /> : <Eye aria-hidden size={18} strokeWidth={1.9} />}
      </button>
    </span>
  );
}

export default function SignInForm({ auth, google = true }: Props) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const problem = auth.browser.problem || (auth.problem && "Sign-in problem: " + auth.problem);
  const msg = shown ?? (problem ? { text: problem, bad: true } : null);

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
    setMsg(null);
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
          <button type="button" className="btn oauth block" onClick={() => oauth(auth.signInWithGoogle)} disabled={!auth.ready}>
            <GoogleLogo />
            Continue with Google
          </button>
          <button type="button" className="btn oauth block" onClick={() => oauth(auth.signInWithGitHub)} disabled={!auth.ready}>
            <GitHubLogo />
            Continue with GitHub
          </button>
          {auth.browser.step !== "idle" && (
            <div className="notice auth-links" role="status">
              {auth.browser.step === "waiting" ? "Finish signing in in your browser." : "Signing you in…"}
              {auth.browser.step === "waiting" && (
                <button type="button" className="link-btn" onClick={auth.cancelBrowser}>
                  Cancel
                </button>
              )}
            </div>
          )}
          <p className="hint divider">or with email</p>
        </>
      )}
      <form onSubmit={submit} className="panel">
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={200} />
        </label>
        <label className="field">
          <span>Password</span>
          <PasswordInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            minLength={mode === "up" ? MIN_PASSWORD : undefined}
            required
            maxLength={200}
          />
        </label>
        {mode === "up" && <p className="hint">At least {MIN_PASSWORD} characters.</p>}
        <button type="submit" className="btn primary block" disabled={busy || !auth.ready}>
          {busy ? "…" : mode === "in" ? "Sign in" : "Create account"}
        </button>
        <div className="auth-links">
          <button type="button" className="link-btn" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}>
            {mode === "in" ? "New here? Create account" : "Have an account? Sign in"}
          </button>
          {mode === "in" && (
            <button type="button" className="link-btn" onClick={forgot} disabled={busy}>
              Forgot password?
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
        <PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" minLength={MIN_PASSWORD} required maxLength={200} />
      </label>
      <div className="row">
        <button type="submit" className="btn primary">
          Save password
        </button>
      </div>
      {msg && <p className="notice" role="status">{msg}</p>}
    </form>
  );
}

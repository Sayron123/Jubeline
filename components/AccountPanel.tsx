"use client";

import { useEffect, useState } from "react";
import { createPairCode, unpairAll } from "@/lib/pairing";
import { getSupabase } from "@/lib/supabase";
import type { Auth } from "@/lib/useAuth";
import type { SyncStatus } from "@/lib/useSync";

type Props = {
  auth: Auth;
  sync: SyncStatus;
  onSyncNow: () => void;
  remote: { linked: "off" | "connecting" | "on" | "error"; phones: number };
  mini: { supported: boolean; open: boolean; error: string; onOpen: () => void; onClose: () => void };
};

const SYNC_TEXT: Record<SyncStatus, string> = {
  off: "Saved on this device only.",
  syncing: "Syncing…",
  synced: "Synced.",
  offline: "Can't reach Supabase. Everything is saved on this device and will sync when it answers.",
};

export default function AccountPanel({ auth, sync, onSyncNow, remote, mini }: Props) {
  const [msg, setMsg] = useState("");
  const [pair, setPair] = useState<{ code: string; expiresAt: number } | null>(null);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!pair) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((pair.expiresAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setPair(null);
    }, 500);
    return () => clearInterval(t);
  }, [pair]);

  const signIn = async () => {
    const err = await auth.signInWithGoogle();
    if (err) setMsg(err);
  };

  const makeCode = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setMsg("");
    const r = await createPairCode(sb);
    if ("error" in r) setMsg(r.error);
    else {
      setPair(r);
      setLeft(Math.round((r.expiresAt - Date.now()) / 1000));
    }
  };

  const unpair = async () => {
    const sb = getSupabase();
    if (!sb) return;
    const err = await unpairAll(sb);
    setMsg(err ?? "All paired phones were removed.");
  };

  const remoteUrl = typeof window === "undefined" ? "/remote" : `${window.location.origin}/remote`;

  return (
    <div className="panel">
      {!auth.configured ? (
        <p className="notice">Login and sync are off: Supabase is not set up yet. Playlists stay on this device.</p>
      ) : auth.user ? (
        <>
          <p>
            Signed in as <strong>{auth.user.email}</strong>
          </p>
          <p className="hint" role="status">
            {SYNC_TEXT[sync]}
          </p>
          <div className="row wrap">
            <button type="button" className="btn" onClick={onSyncNow}>
              Sync now
            </button>
            <button type="button" className="btn" onClick={() => void auth.signOut()}>
              Sign out
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="hint">Sign in to sync playlists, likes and history across devices, and to use the phone remote.</p>
          <div className="row">
            <button type="button" className="btn solid" onClick={signIn} disabled={!auth.ready}>
              Sign in with Google
            </button>
          </div>
        </>
      )}

      {auth.user && (
        <section aria-label="Phone remote" className="panel">
          <h3 className="r-h">Phone remote</h3>
          <p className="hint" role="status">
            {remote.linked === "on"
              ? remote.phones > 0
                ? `${remote.phones} phone${remote.phones === 1 ? "" : "s"} connected.`
                : "Ready. Open the remote on your phone."
              : remote.linked === "connecting"
                ? "Connecting…"
                : remote.linked === "error"
                  ? "Can't reach Supabase Realtime. Retrying…"
                  : "Remote is off."}
          </p>
          <p className="hint">
            On your phone open <strong>{remoteUrl}</strong> and sign in with the same Google account, or pair with a code.
          </p>
          {pair ? (
            <p className="pair-code" aria-live="polite">
              <span>{pair.code}</span>
              <small>one use, {left}s left</small>
            </p>
          ) : (
            <div className="row wrap">
              <button type="button" className="btn" onClick={makeCode}>
                Pair a phone with a code
              </button>
              <button type="button" className="btn" onClick={unpair}>
                Remove paired phones
              </button>
            </div>
          )}
        </section>
      )}

      <section aria-label="Mini player" className="panel">
        <h3 className="r-h">Mini player</h3>
        {mini.supported ? (
          <div className="row wrap">
            <button type="button" className="btn solid" onClick={mini.open ? mini.onClose : mini.onOpen}>
              {mini.open ? "Close mini player" : "Pop out mini player"}
            </button>
          </div>
        ) : (
          <p className="hint">This browser can&apos;t pop out the player. Use Chrome, Edge or Brave on a PC.</p>
        )}
        <p className="hint">A small always-on-top window with the song and buttons. Keep this tab open: the music plays here.</p>
        {mini.error && <p className="notice">{mini.error}</p>}
      </section>

      {msg && (
        <p className="notice" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}

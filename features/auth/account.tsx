"use client";

import type { Auth } from "./auth";
import { useDesktop } from "@/features/dev/bridge";
import SignInForm, { NewPasswordForm } from "./form";
import type { Link } from "@/features/remote/link";
import Phones from "@/features/remote/phones";
import { canRetry, SYNC_PURPOSE, SYNC_TEXT, type SyncStatus } from "@/features/plist/words";

type Props = {
  auth: Auth;
  sync: SyncStatus;
  onSyncNow: () => void;
  onSignOut: () => void;
  remote: { linked: Link; phones: number };
  mini: { supported: boolean; open: boolean; error: string; onOpen: () => void; onClose: () => void };
};

export default function AccountPanel({ auth, sync, onSyncNow, onSignOut, remote, mini }: Props) {
  const native = useDesktop();
  return (
    <div className="panel">
      {auth.recovering && <NewPasswordForm auth={auth} />}
      {!auth.configured ? (
        <p className="notice">Signing in isn&apos;t available here. Your music is saved on this device.</p>
      ) : auth.usr ? (
        <>
          <p>
            Signed in as <strong>{auth.usr.email}</strong>
          </p>
          <p className="hint">{SYNC_PURPOSE}</p>
          <p className="hint" role="status">
            {SYNC_TEXT[sync]}
          </p>
          <div className="row wrap">
            {canRetry(sync) && (
              <button type="button" className="btn" onClick={onSyncNow}>
                Try again
              </button>
            )}
            <button type="button" className="btn" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </>
      ) : (
        <>
          <Phones auth={auth} remote={remote} />
          <h3 className="r-h">Your account</h3>
          <p className="hint">Sign in to keep your playlists, likes and history the same on every device. Only you can see them.</p>
          <SignInForm auth={auth} />
        </>
      )}

      {auth.usr && <Phones auth={auth} remote={remote} />}

      <section aria-label="Mini player" className="panel">
        <h3 className="r-h">Mini player</h3>
        {mini.supported ? (
          <div className="row wrap">
            <button type="button" className="btn solid" onClick={mini.open ? mini.onClose : mini.onOpen}>
              {native ? "Shrink to mini player" : mini.open ? "Close mini player" : "Pop out mini player"}
            </button>
          </div>
        ) : (
          <p className="hint">This browser can&apos;t pop out the player. Use Chrome, Edge or Brave on a PC.</p>
        )}
        <p className="hint">
          {native
            ? "Shrinks this window to a small player that stays on top. The song keeps playing."
            : "A small always-on-top window with the song and buttons. Keep this tab open: the music plays here."}
        </p>
        {mini.error && <p className="notice">{mini.error}</p>}
      </section>
    </div>
  );
}

"use client";

import type { Auth } from "./auth";
import { useDesktop } from "@/features/dev/bridge";
import SignInForm, { NewPasswordForm } from "./form";
import Control, { ControlByCode } from "@/features/remote/control";
import type { Host } from "@/features/remote/host";
import { thisDevice } from "@/features/remote/me";
import Phones from "@/features/remote/phones";
import type { Player } from "@/features/remote/players";
import { canRetry, SYNC_PURPOSE, SYNC_TEXT, type SyncStatus } from "@/features/plist/words";
import SyncLine from "@/shared/ui/sync";

type Props = {
  auth: Auth;
  sync: SyncStatus;
  onSyncNow: () => void;
  onSignOut: () => void;
  remote: Host;
  /** On a phone: the open PCs with this account, and whether this phone plays music itself. */
  pcs: Player[];
  playing: boolean;
  mini: { supported: boolean; open: boolean; error: string; onOpen: () => void; onClose: () => void };
};

export default function AccountPanel({ auth, sync, onSyncNow, onSignOut, remote, pcs, playing, mini }: Props) {
  const native = useDesktop();
  const { phone } = thisDevice();
  const who = auth.usr ? "in" : "out";
  const syncFailed = canRetry(sync) || sync === "expired";
  return (
    <div className="panel">
      {auth.recovering && <NewPasswordForm auth={auth} />}
      {phone ? <Control key={who} auth={auth} pcs={pcs} playing={playing} /> : <Phones key={who} auth={auth} remote={remote} />}

      <section className="card" aria-label="Your account">
        <h3>Your account</h3>
        {!auth.configured ? (
          <p className="notice">Signing in isn&apos;t available here. Your music is saved on this device.</p>
        ) : auth.usr ? (
          <>
            <p className="card-state">
              <small>Signed in as</small> <strong>{auth.usr.email}</strong>
            </p>
            <SyncLine
              as="p"
              className={syncFailed ? "card-warn" : "hint"}
              look={sync === "syncing" ? "busy" : sync === "synced" ? "done" : sync === "off" ? "device" : "trouble"}
              text={SYNC_TEXT[sync]}
            />
            {canRetry(sync) && (
              <button type="button" className="btn solid" onClick={onSyncNow}>
                Try again
              </button>
            )}
            <button type="button" className={sync === "expired" ? "btn solid" : "btn"} onClick={onSignOut}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <p className="card-state">Not signed in</p>
            <p className="hint">{SYNC_PURPOSE} Only you can see them.</p>
            <SignInForm auth={auth} />
          </>
        )}
      </section>

      {phone && <ControlByCode key={who + "-code"} auth={auth} playing={playing} />}

      {!phone && (
        <section aria-label="Mini player" className="card">
          <h3>Mini player</h3>
          {mini.supported ? (
            <>
              <button type="button" className="btn" onClick={mini.open ? mini.onClose : mini.onOpen}>
                {native ? "Shrink to mini player" : mini.open ? "Close mini player" : "Pop out mini player"}
              </button>
              <p className="hint">
                {native
                  ? "A small player that stays on top. The song keeps playing."
                  : "A small window that stays on top. Keep this tab open, because the music plays here."}
              </p>
            </>
          ) : (
            <p className="hint">This browser can&apos;t pop out the player. Use Chrome, Edge or Brave on a PC.</p>
          )}
          {mini.error && <p className="notice">{mini.error}</p>}
        </section>
      )}
    </div>
  );
}

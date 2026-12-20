import { useState } from "react";
import { Btn, Inp } from "@/shared/ui";
import { NewPasswordForm } from "@/features/auth/form";
import type { SessionActions } from "./leave";

export default function Account({ auth, leave, busy }: SessionActions) {
  const [confirm, setConfirm] = useState("");
  const [reset, setReset] = useState(false);
  const provider = auth.ses?.user.app_metadata.provider;
  if (!auth.ready) return <p>Loading your account…</p>;
  if (!auth.usr)
    return (
      <>
        <p>Sign in to sync playlists, likes, history and preferences across devices.</p>
        <div>
          <a className="btn solid" href="/login">
            Sign in
          </a>
        </div>
      </>
    );
  return (
    <>
      <h3>Signed in</h3>
      <p>{auth.usr.email || provider || "Jubeline account"}</p>
      <div className="pref-actions">
        <Btn disabled={busy} onClick={() => leave("switch")}>
          Switch account
        </Btn>
        <Btn disabled={busy} onClick={() => leave("local")}>
          Log out
        </Btn>
      </div>
      <small>
        Unsynced library changes can stay in this account’s local cache. Remove personal API keys in AI before sharing
        this device.
      </small>
      {provider === "email" && (
        <>
          <div>
            <Btn aria-expanded={reset} onClick={() => setReset(!reset)}>
              Change password
            </Btn>
          </div>
          {reset && <NewPasswordForm auth={auth} />}
        </>
      )}
      <details className="pref-danger">
        <summary>Delete account</summary>
        <p>
          This permanently deletes your account, library, settings, sessions and phone pairings. Saved API keys will be
          removed from this device. Other local files stay on your devices.
        </p>
        <label className="pref-stack">
          Type DELETE to confirm
          <Inp autoComplete="off" value={confirm} onChange={(ev) => setConfirm(ev.target.value)} />
        </label>
        <Btn disabled={busy || confirm !== "DELETE"} onClick={() => leave("delete")}>
          Delete account
        </Btn>
      </details>
    </>
  );
}

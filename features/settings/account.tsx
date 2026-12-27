import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Btn, Icn, Inp } from "@/shared/ui";
import { Link } from "@/shared/nav";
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
        <p>Sign in to sync playlists, likes, followed artists, history and preferences across devices.</p>
        <div>
          <Link className="btn solid" href="/login">
            Sign in
          </Link>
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
        Switching keeps you signed in until you sign in to another account. Library changes that haven’t synced stay
        here. Remove your own API keys in AI before you share this device.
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
        <summary>
          <Icn icon={Trash2} size={16} /> Delete account
        </summary>
        <p>
          This permanently deletes your account, library, settings, sessions and phone pairings. Saved API keys will be
          removed from this device. Other local files stay on your devices.
        </p>
        <label className="pref-stack">
          Type DELETE to confirm
          <Inp autoComplete="off" value={confirm} onChange={(ev) => setConfirm(ev.target.value)} />
        </label>
        <Btn disabled={busy || confirm !== "DELETE"} onClick={() => leave("delete")}>
          <Icn icon={Trash2} size={16} /> Delete account
        </Btn>
      </details>
    </>
  );
}

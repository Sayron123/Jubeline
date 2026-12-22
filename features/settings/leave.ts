import { useState } from "react";
import type { Auth } from "@/features/auth/auth";
import { writeKey } from "@/features/auth/keys";
import { getSupabase } from "@/features/auth/supabase";
import { api } from "@/shared/lib/site";
import { clearLocal, startSwitch } from "./switch";

export type Leave = "local" | "global" | "switch" | "delete";

export function useLeave(auth: Auth, beforeLeave?: () => Promise<boolean>) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  /** "switch" only opens the sign-in screen. The session ends when another account signs in there. */
  async function leave(mode: Leave) {
    const sb = getSupabase();
    const id = auth.usr?.id;
    if (!sb || !id || busy) return;
    setMsg("");
    setBusy(true);
    try {
      const removeLibrary = mode === "delete" || !!(await beforeLeave?.());
      const { data } = await sb.auth.getSession();
      if (!data.session || data.session.user.id !== id) {
        setMsg("Your session changed. Reload this page.");
        return;
      }
      if (mode === "switch") {
        if (startSwitch(data.session, removeLibrary)) window.location.assign("/login");
        else setMsg("Couldn’t open the sign-in screen. Allow site storage in your browser and try again.");
        return;
      }
      if (mode === "delete") {
        const res = await api("/api/account", {
          method: "DELETE",
          headers: { authorization: "Bearer " + data.session.access_token, "x-confirm-delete": id },
        });
        if (!res.ok) {
          setMsg("Couldn’t delete your account. Check your connection and sign in again.");
          return;
        }
        await Promise.allSettled([writeKey("youtube", ""), writeKey("gemini", "")]);
      }
      const { error: err } = await sb.auth.signOut({ scope: mode === "global" ? "global" : "local" });
      if (err && mode === "global") {
        setMsg("Couldn’t sign out everywhere. Try again when connected.");
        return;
      }
      clearLocal(id, removeLibrary);
      window.location.assign("/player");
    } catch {
      setMsg("Couldn’t finish the request. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return { auth, leave, busy, msg };
}

export type SessionActions = ReturnType<typeof useLeave>;

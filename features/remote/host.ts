"use client";

import { useMemo, useRef, useSyncExternalStore } from "react";
import { getSupabase } from "@/features/auth/supabase";
import { NO_LINK, remoteLink } from "./link";
import { HEARTBEAT_MS, parseCmd, type RemoteCmd, type RemoteState } from "./protocol";

type Opts = {
  userId: string | null;
  getState: () => Omit<RemoteState, "at">;
  onCmd: (c: RemoteCmd) => void;
};

let guest: string | null = null;

/** Follows the guest session a PC gets when it connects a phone without an account. */
function watchGuest(tell: () => void) {
  const auth = getSupabase()?.auth.onAuthStateChange((_, ses) => {
    guest = ses?.user.is_anonymous ? ses.user.id : null;
    tell();
  });
  return () => auth?.data.subscription.unsubscribe();
}

/** Lets paired phones control this player. Signed-in PCs use their account, others their guest session if they have one. */
export function useRemoteHost({ userId, getState, onCmd }: Opts) {
  const guestId = useSyncExternalStore(
    watchGuest,
    () => guest,
    () => null,
  );
  const owner = userId ?? guestId;
  const now = useRef({ getState, onCmd });
  now.current = { getState, onCmd };

  const link = useMemo(() => {
    const tellState = () => link.send(now.current.getState());
    const link = remoteLink({
      owner,
      side: "pc",
      greet: tellState,
      every: HEARTBEAT_MS,
      hear(payload) {
        const cmd = parseCmd(payload);
        if (!cmd) return;
        if (cmd.t !== "hello") now.current.onCmd(cmd);
        setTimeout(tellState, cmd.t === "hello" ? 0 : 250); // after the player has reacted
      },
    });
    return link;
  }, [owner]);
  const { link: linked, peers: phones } = useSyncExternalStore(link.subscribe, link.get, () => NO_LINK);

  return { phones, linked };
}

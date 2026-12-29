"use client";

import { useMemo, useRef, useSyncExternalStore } from "react";
import { getSupabase } from "@/features/auth/supabase";
import { oldPhoneWaits, phonesOf, playerDesk } from "./desk";
import { remoteLink } from "./link";
import { address, thisDevice } from "./me";
import type { Player } from "./players";
import type { RemoteCmd, RemoteState } from "./protocol";
import { shown } from "./shown";
import { NO_LINK, type Link } from "./wire";

type Opts = {
  userId: string | null;
  getState: () => Omit<RemoteState, "at">;
  onCmd: (c: RemoteCmd) => void;
};

/** The remote as this player sees it. */
export type Host = {
  linked: Link;
  /** Phones that control this player. */
  phones: number;
  /** An old phone app is connected but can't say which player it means. */
  waits: boolean;
  /** What phones call this player, when there are several to choose from. */
  name: string;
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

/**
 * Lets paired phones control this player. Signed-in PCs use their account, others their guest session if they
 * have one. A phone's own player takes no part: it is not a PC, and would answer in place of one.
 */
export function useRemoteHost({ userId, getState, onCmd }: Opts): Host {
  const guestId = useSyncExternalStore(
    watchGuest,
    () => guest,
    () => null,
  );
  const me = useSyncExternalStore(address.subscribe, thisDevice, thisDevice);
  const owner = me.phone ? null : (userId ?? guestId);
  const now = useRef({ getState, onCmd });
  now.current = { getState, onCmd };

  const desk = useMemo(
    () =>
      playerDesk(remoteLink, {
        owner,
        me: { dev: me.dev, name: me.name },
        state: () => now.current.getState(),
        run: (cmd) => now.current.onCmd(cmd),
        code: shown.code,
        onPhoneUsedCode: shown.phoneConnected,
      }),
    [owner, me],
  );
  const seen = useSyncExternalStore(desk.subscribe, desk.get, () => NO_LINK);
  const several = seen.players.length > 1;
  return {
    linked: seen.link,
    phones: phonesOf(seen).length,
    waits: oldPhoneWaits(seen),
    name: several ? (seen.players.find((p) => p.key === seen.key)?.name ?? "") : "",
  };
}

/** On a phone with an account: the PCs that have the player open right now. Always empty on a PC. */
export function usePcs(userId: string | null): Player[] {
  const owner = thisDevice().phone ? userId : null;
  const link = useMemo(() => remoteLink({ owner, side: "watch" }), [owner]);
  return useSyncExternalStore(link.subscribe, link.get, () => NO_LINK).players.filter((p) => p.dev);
}

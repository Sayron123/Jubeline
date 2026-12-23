import { useSyncExternalStore } from "react";
import { getSupabase } from "@/features/auth/supabase";
import { codeClaimer } from "./claim";
import { lastPc } from "./last";
import { claimPairCode } from "./pair";
import { PAIR_TEXT } from "./words";

export const last = lastPc(() => localStorage);
export const useLast = () => useSyncExternalStore(last.subscribe, last.get, () => null);

/** `connect` uses a pairing code and returns what went wrong, or null. `drop` forgets a PC that no longer lets this phone in. */
export const { use: connect, drop } = codeClaimer({
  last,
  session: async () => (await getSupabase()?.auth.getSession())?.data.session?.user.id,
  claim: async (code) => {
    const sb = getSupabase();
    return sb ? claimPairCode(sb, code) : { error: PAIR_TEXT.refused };
  },
});

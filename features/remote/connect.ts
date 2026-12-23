import { useSyncExternalStore } from "react";
import { getSupabase } from "@/features/auth/supabase";
import { lastPc } from "./last";
import { claimPairCode } from "./pair";
import { PAIR_TEXT } from "./words";

export const last = lastPc(() => localStorage);
export const useLast = () => useSyncExternalStore(last.subscribe, last.get, () => null);

/** Uses a pairing code and makes its PC the one the remote opens. Returns what went wrong, or null. */
export async function connect(code: string): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return PAIR_TEXT.refused;
  const res = await claimPairCode(sb, code);
  if ("error" in res) return res.error;
  last.choose(res.me, res.owner, { code });
  return null;
}

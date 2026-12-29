import type { SupabaseClient } from "@supabase/supabase-js";
import { check, isOnline, logProblem, problemOf, type Refusal } from "@/shared/lib/problem";
import { address } from "./me";
import { shown } from "./shown";
import { CLAIM_TEXT, NO_GUESTS, PAIR_TEXT, SIGN_IN_FIRST } from "./words";

type Failed = { error: string };

function explain(what: string, err: unknown): string {
  logProblem(what, err);
  const { code, message } = (err ?? {}) as Partial<Refusal>;
  // Older auth servers send only the text.
  if (code === "anonymous_provider_disabled" || /anonymous sign-ins/i.test(message ?? "")) return NO_GUESTS;
  return PAIR_TEXT[problemOf(err, isOnline())];
}

/** The current session, or a new guest one for a device without an account. */
async function session(sb: SupabaseClient): Promise<{ id: string; guest: boolean; made: boolean }> {
  const { data } = await sb.auth.getSession();
  if (data.session) return { id: data.session.user.id, guest: !!data.session.user.is_anonymous, made: false };
  const res = await sb.auth.signInAnonymously();
  if (res.error) throw res.error;
  return { id: res.data.user!.id, guest: true, made: true };
}

const first = (data: unknown) => (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;

const SERVER_CODE_LIFETIME_MS = 5 * 60_000;

/**
 * Puts a new one-time code on this PC's screen. Without an account the PC becomes a guest first.
 */
export async function showPairCode(sb: SupabaseClient): Promise<string | null> {
  try {
    const me = await session(sb);
    const res = await sb.rpc("create_pair_code");
    if (res.error && me.guest) {
      if (me.made) await sb.auth.signOut({ scope: "local" });
      // Until the guest_pairing migration runs, only accounts may make codes.
      if (problemOf({ code: res.error.code, status: res.status }) === "refused") return SIGN_IN_FIRST;
    }
    check(res);
    const row = first(res.data);
    if (!row?.pair_code) return PAIR_TEXT.failed;
    const expiresAt = Date.parse(String(row.pair_expires_at)) || Date.now() + SERVER_CODE_LIFETIME_MS;
    shown.show({ code: String(row.pair_code), expiresAt, owner: me.id });
    return null;
  } catch (err) {
    return explain("pair code", err);
  }
}

export async function newPhonePairedWithCode(sb: SupabaseClient, { owner, expiresAt }: { owner: string; expiresAt: number }): Promise<boolean> {
  try {
    const made = new Date(expiresAt - SERVER_CODE_LIFETIME_MS).toISOString();
    const res = await sb.from("remote_links").select("guest").eq("owner", owner).gt("created_at", made).limit(1);
    check(res);
    return !!res.data?.length;
  } catch {
    return false;
  }
}

/**
 * Trades a code for control of the PC that shows it. A phone without an account becomes a guest first.
 *
 * @returns who asked and whose PC it is. They are the same when the phone is signed in to the PC's account.
 */
export async function claimPairCode(sb: SupabaseClient, code: string): Promise<{ me: string; owner: string } | Failed> {
  try {
    const { id: me } = await session(sb);
    const res = await sb.rpc("claim_pair_code", { p_code: code });
    check(res);
    const row = first(res.data);
    if (row?.problem === "own_account") return { me, owner: me };
    if (!row?.owner_id) return { error: CLAIM_TEXT[String(row?.problem)] ?? PAIR_TEXT.failed };
    const owner = String(row.owner_id);
    // One PC at a time, so the next visit opens this one.
    await sb.from("remote_links").delete().eq("guest", me).neq("owner", owner);
    return { me, owner };
  } catch (err) {
    return { error: explain("pairing", err) };
  }
}

/** The PC this phone was paired with, or null. */
export async function pairedOwner(sb: SupabaseClient, me: string): Promise<{ owner: string | null } | Failed> {
  try {
    const res = await sb.from("remote_links").select("owner").eq("guest", me).order("created_at", { ascending: false }).limit(1);
    check(res);
    const owner = first(res.data)?.owner;
    return { owner: owner ? String(owner) : null };
  } catch (err) {
    return { error: explain("paired PC", err) };
  }
}

/** How many phones are paired with this PC by code, connected or not. 0 when that can't be read. */
export async function pairedPhones(sb: SupabaseClient, me: string): Promise<number> {
  try {
    const res = await sb.from("remote_links").select("guest").eq("owner", me);
    check(res);
    return res.data?.length ?? 0;
  } catch (err) {
    logProblem("paired phones", err);
    return 0;
  }
}

/**
 * Ends every pairing with this PC. Returns what went wrong, or null.
 *
 * Supabase asks who may be on a channel only when a phone joins and when its session is renewed, so a phone that is
 * connected now stays on it for up to an hour. This player therefore moves: a guest PC leaves the channel for good, as
 * its next code makes a new one, and any PC gets a new address, which the phone doesn't know.
 */
export async function unpairAll(sb: SupabaseClient, me: string): Promise<string | null> {
  try {
    check(await sb.from("remote_links").delete().eq("owner", me));
    address.renew();
    const { data } = await sb.auth.getSession();
    if (data.session?.user.is_anonymous) await sb.auth.signOut({ scope: "local" });
    return null;
  } catch (err) {
    return explain("remove phones", err);
  }
}

/** Ends this phone's own pairing. False when nothing was removed, as before the guest_pairing migration. */
export async function leavePc(sb: SupabaseClient, me: string): Promise<boolean> {
  try {
    const res = await sb.from("remote_links").delete().eq("guest", me).select("owner");
    check(res);
    return !!res.data?.length;
  } catch (err) {
    logProblem("disconnect", err);
    return false;
  }
}

import type { Problem } from "@/shared/lib/problem";
import type { Seen } from "./link";

/** Why a pairing step failed. */
export const PAIR_TEXT: Record<Problem, string> = {
  offline: "Can't connect. Check your internet and try again.",
  expired: "You've been signed out. Sign in and try again.",
  refused: "Connecting a phone isn't available right now.",
  slow: "That took too long. Try again.",
  busy: "Too many tries. Wait a few minutes, then try again.",
  failed: "That didn't work. Try again.",
};

export const NO_GUESTS = "Connecting with a code isn't available yet. Sign in with the same account on your PC and phone instead.";
export const SIGN_IN_FIRST = "Sign in on this PC first, then connect your phone.";

/** Answers from claim_pair_code(). */
export const CLAIM_TEXT: Record<string, string> = {
  invalid: "That code is wrong or has run out. Get a new one on your PC.",
  locked: "Too many wrong codes. Wait 10 minutes, then try again.",
};

export type Status = { ok: boolean; label: string; help?: string };

/** What the phone says about its connection. `fresh` is whether the PC was heard from in the last few seconds. */
export function phoneStatus({ link, peers, met }: Seen, fresh: boolean, online: boolean): Status {
  if (!online) return { ok: false, label: "No internet", help: "This phone is offline. The remote comes back when it reconnects." };
  if (link === "refused") return { ok: false, label: "Not connected", help: "This phone isn't allowed to control that PC right now." };
  if (link === "error") return { ok: false, label: "Not connected", help: "Can't connect right now. Trying again…" };
  if (link === "off") return { ok: false, label: "Not connected", help: "The connection closed. Reload this page to connect again." };
  if (link === "connecting" || !met) return { ok: false, label: "Connecting…" };
  if (fresh) return { ok: true, label: "Connected" };
  return peers
    ? { ok: false, label: "Connecting…" }
    : { ok: false, label: "PC not found", help: "Open the Jubeline player on your PC and keep it open." };
}

/** What the PC says about phones. */
export function hostStatus(link: Seen["link"], phones: number): string {
  if (link === "refused") return "This device isn't allowed to use the phone remote right now.";
  if (link === "error") return "Can't connect right now. Trying again…";
  if (link === "connecting") return "Connecting…";
  if (link === "off") return "";
  return phones ? `${phones} phone${phones === 1 ? "" : "s"} connected.` : "No phone connected right now.";
}

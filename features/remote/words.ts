import type { Problem } from "@/shared/lib/problem";
import type { Choice } from "./players";
import type { Link, Seen } from "./wire";

/** Why a pairing step failed. */
export const PAIR_TEXT: Record<Problem, string> = {
  offline: "Can't connect. Check your internet and try again.",
  expired: "You've been signed out. Sign in and try again.",
  refused: "Connecting a phone isn't available right now.",
  slow: "That took too long. Try again.",
  busy: "Too many tries. Wait a few minutes, then try again.",
  full: "That didn't work. Try again.",
  failed: "That didn't work. Try again.",
};

export const NO_GUESTS = "Connecting with a code isn't available yet. Sign in with the same account on your PC and phone instead.";
export const SIGN_IN_FIRST = "Sign in on this PC first, then connect your phone.";

export const NOT_A_CODE = "That isn't a Jubeline code. Scan the one your PC shows under Account, Connect a phone.";
export const NO_CAMERA = "Jubeline can't use the camera. Allow it in your phone's settings, or type the code instead.";
export const NO_SITE_CAMERA = "Your browser blocks the camera here. Allow it for this site, or type the code instead.";
export const SCAN_FAILED = "The scanner didn't work. Try again, or type the code instead.";
export const MUSIC_STOPS = "The music on this phone stops when the remote opens.";

/** Answers from claim_pair_code(). */
export const CLAIM_TEXT: Record<string, string> = {
  invalid: "That code is wrong, already used or has run out. Get a new one on your PC.",
  locked: "Too many wrong codes. Wait 10 minutes, then try again.",
};

export const PHONE_CONNECTED = "Phone connected. It remembers this PC, so it needs no code next time.";
export const CODE_USED = "That code has been used. If your phone isn't connected, get a new one.";

export const REMOVED = "Paired phones removed.";
export const REMOVED_OWN = "Paired phones removed. A phone signed in to your account may ask you to choose this PC again.";

export const PAIRING_ENDED = "This phone and your PC aren't connected anymore. Get a new code on your PC to connect again.";

export type Status = { ok: boolean; label: string; help?: string; needsManualRetry?: boolean };

/** Why the phone controls nothing, for each choice that is not a player. */
const NO_PLAYER: Record<Exclude<Choice["is"], "player">, Status> = {
  none: { ok: false, label: "PC not found", help: "Open the Jubeline player on your PC and keep it open." },
  gone: { ok: false, label: "PC not found", help: "The PC you used last isn't open. Open the Jubeline player on it and keep it open." },
  pick: { ok: false, label: "Choose a PC" },
  ask: { ok: false, label: "Connecting…" },
  code: { ok: false, label: "Not connected", help: "More than one Jubeline player is open. Get a new code on the PC you want to control." },
  old: {
    ok: false,
    label: "Not connected",
    help: "An older Jubeline is open, and this phone can't tell which PC is which. Update Jubeline on your PCs, or keep only one open.",
  },
};

/** What the phone says about its connection. `fresh` is whether the PC was heard from in the last few seconds. */
export function phoneStatus({ link, met }: Pick<Seen, "link" | "met">, is: Choice["is"], fresh: boolean, online: boolean): Status {
  if (!online) return { ok: false, label: "No internet", help: "This phone is offline. The remote comes back when it reconnects." };
  // Supabase sends the public key while no session is loaded, and Realtime refuses that until the session is back.
  if (link === "refused" || link === "error") return { ok: false, label: "Not connected", help: "Can't connect right now. Trying again…" };
  if (link === "off") return { ok: false, label: "Not connected", help: "The connection closed.", needsManualRetry: true };
  if (link === "connecting" || !met) return { ok: false, label: "Connecting…" };
  if (is !== "player") return NO_PLAYER[is];
  return fresh ? { ok: true, label: "Connected" } : { ok: false, label: "Connecting…" };
}

/** What the PC says about phones. `waits` is whether an old phone app is there that can't choose between players. */
export function hostStatus(link: Link, phones: number, waits = false): string {
  if (link === "refused") return "This device isn't allowed to use the phone remote right now.";
  if (link === "error") return "Can't connect right now. Trying again…";
  if (link === "connecting") return "Connecting…";
  if (link === "off") return "";
  if (waits) return "A phone with an older Jubeline can't choose between your open players. Update it, or keep only one player open.";
  return phones ? `${phones} phone${phones === 1 ? "" : "s"} connected.` : "No phone connected right now.";
}

/** The question in the pop-up on the phone. */
export const askText = (pcs: number) => (pcs === 1 ? "Jubeline is open on your PC. Control it?" : `Jubeline is open on ${pcs} of your PCs. Control one?`);

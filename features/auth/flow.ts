import type { SupabaseClient } from "@supabase/supabase-js";
import { CALLBACK, EXPIRED, explain, readCallback } from "./callback.ts";

/*
 * Google and GitHub sign-in for the desktop and Android apps. It happens in the person's browser, which answers
 * with a link that native.ts passes to `receiveLink`. The website does not use this.
 */

export type SignIn = { step: "idle" | "waiting" | "finishing"; problem: string };

/** The one sign-in that may be answered. Stored, because the link can be what starts the app. */
type Flow = { id: string; flowId: string | null; at: number };

const KEY = "jubeline:signin";
/** Supabase drops a sign-in 5 minutes after it starts. The rest is slack. */
export const LIFE = 6 * 60_000;

const IDLE: SignIn = { step: "idle", problem: "" };
let state = IDLE;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export const signInNow = () => state;

export function onSignIn(changed: () => void) {
  listeners.add(changed);
  return () => void listeners.delete(changed);
}

function set(next: SignIn) {
  state = next;
  listeners.forEach((changed) => changed());
}

function saved(): Flow | null {
  try {
    const flow = JSON.parse(localStorage.getItem(KEY) ?? "null") as Flow | null;
    return flow?.id ? flow : null;
  } catch {
    return null;
  }
}

/** Ends the current sign-in, so its link no longer does anything. Whoever is signed in stays signed in. */
export function cancelSignIn(problem = "") {
  clearTimeout(timer);
  localStorage.removeItem(KEY);
  set(problem ? { step: "idle", problem } : IDLE);
}

function wait(flow: Flow) {
  clearTimeout(timer);
  timer = setTimeout(cancelSignIn, flow.at + LIFE - Date.now(), EXPIRED);
  set({ step: "waiting", problem: "" });
}

/** Goes back to waiting when the app was closed during a sign-in. An old one stays silent unless its link comes. */
export function resumeSignIn() {
  const flow = saved();
  if (flow && Date.now() - flow.at < LIFE) wait(flow);
}

/**
 * Starts a sign-in and opens the provider's page. It replaces a sign-in that is still waiting, so picking
 * the other provider fixes a wrong pick. Problems end up in `signInNow()`.
 *
 * @param back - address of the RETURN page. Supabase sends the browser there, with this sign-in's id added
 * @param open - shows an address in the browser. It also gets the full address that this sign-in ends at
 */
export async function startSignIn(
  sb: SupabaseClient,
  provider: "google" | "github",
  back: string,
  open: (url: string, back: string) => Promise<unknown>,
) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
  const end = `${back}/${id}`;
  try {
    const { data, error } = await sb.auth.signInWithOAuth({
      provider,
      options: { redirectTo: end, skipBrowserRedirect: true },
    });
    if (error) throw error;
    const flow: Flow = { id, flowId: data.flowId ?? null, at: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(flow));
    wait(flow);
    await open(data.url, end);
  } catch {
    const now = saved();
    if (!now || now.id === id) cancelSignIn("Your browser could not be opened. Try again.");
  }
}

/**
 * Finishes the waiting sign-in if this link is its answer. The app exchanges the code itself because only
 * it holds the PKCE verifier, so a code from someone else's sign-in is worthless here.
 *
 * @param base - where answers arrive on this device
 * @returns false when the link was ignored
 */
export async function receiveLink(sb: SupabaseClient, link: string, base = CALLBACK): Promise<boolean> {
  const flow = saved();
  const answer = flow && readCallback(link, flow.id, base);
  if (!answer) return false;
  cancelSignIn(); // each link works once
  if ("problem" in answer) {
    cancelSignIn(answer.problem);
    return true;
  }
  if (Date.now() - flow.at > LIFE) {
    cancelSignIn(EXPIRED);
    return true;
  }
  const mine: SignIn = { step: "finishing", problem: "" };
  set(mine);
  const problem = await exchange(sb, answer.code, flow.flowId);
  // If this one failed after the person picked again, the newer sign-in keeps the screen.
  if (!problem || state === mine) cancelSignIn(problem);
  return true;
}

/** @returns what went wrong, or "" once signed in. A failure leaves the current session as it was. */
async function exchange(sb: SupabaseClient, code: string, flowId: string | null): Promise<string> {
  try {
    // The id picks this sign-in's own verifier. Without it the newest one is used, and used up.
    const { error } = await sb.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error) return "";
    if (error.name === "AuthRetryableFetchError") return "Can't reach the sign-in service. Check your connection and try again.";
    return explain(error.code);
  } catch {
    return explain(undefined);
  }
}

import { RateLimiter } from "./quota.ts";
import { SharedCache, SharedCap } from "./store.ts";
import type { Who } from "./identity.ts";
import type { Track } from "./types";

// Daily counters and caches are shared through Supabase (see lib/store.ts), so all
// Vercel instances count together. Without Supabase they fall back to per-instance
// memory, and YouTube's own 100/day search bucket is the hard backstop.
const capEnv = Number(process.env.SEARCH_DAILY_CAP);
const CAP = Number.isFinite(capEnv) && capEnv > 0 ? Math.min(capEnv, 100) : 90;

function intEnv(name: string, fallback: number, max: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback;
}

export const searchCap = new SharedCap("youtube-search", CAP);
export const searchCache = new SharedCache<Track[]>("search", 24 * 60 * 60);
export const listCache = new SharedCache<Track[]>("playlist", 6 * 60 * 60, 100);

// ---- Puff (Gemini) ----------------------------------------------------------
// Counts calls to Gemini, not chat messages: simple commands cost nothing.
// The per-minute limiters below stay in memory: they only guard against bursts.
// Gemini's free-tier quota also resets at midnight Pacific time.
export const puffCap = new SharedCap("puff-gemini", intEnv("PUFF_DAILY_CAP", 200, 5000));
export const geminiRpm = new RateLimiter(intEnv("PUFF_RPM", 10, 60), 60_000);
export const puffPerIp = new RateLimiter(12, 60_000);

/** After Gemini itself answers 429, stay off it for a minute. */
export const geminiRest = { until: 0 };

// ---- Per-person daily allowance ----------------------------------------------
// On top of the global caps above, so one person can't use everyone's share.
// Signed-in users get more than guests (guests are counted per network address).
const PER_PERSON = {
  search: { user: () => intEnv("SEARCH_USER_DAILY_CAP", 20, 100), guest: () => intEnv("SEARCH_GUEST_DAILY_CAP", 5, 100) },
  puff: { user: () => intEnv("PUFF_USER_DAILY_CAP", 40, 5000), guest: () => intEnv("PUFF_GUEST_DAILY_CAP", 10, 5000) },
} as const;

const personCaps = new Map<string, SharedCap>();

/** Daily counter for one person and one kind of call. Reset at midnight Pacific like the global ones. */
export function personCap(kind: "search" | "puff", who: Who): SharedCap {
  const name = `${kind}:${who.key}`;
  let cap = personCaps.get(name);
  if (!cap) {
    if (personCaps.size > 5000) personCaps.clear();
    cap = new SharedCap(name, PER_PERSON[kind][who.kind]());
    personCaps.set(name, cap);
  }
  return cap;
}

/** Calls left today for this person and the app as a whole, whichever is smaller. */
export async function leftToday(kind: "search" | "puff", who: Who | null): Promise<number> {
  const global = await (kind === "search" ? searchCap : puffCap).remaining();
  return who ? Math.min(global, await personCap(kind, who).remaining()) : global;
}

import { RateLimiter } from "./quota";
import { SharedCache, SharedCap } from "./store";
import type { Track } from "./types";

// Daily counters and caches are shared through Supabase (see lib/store.ts), so all
// Vercel instances count together. Without Supabase they fall back to per-instance
// memory, and YouTube's own 100/day search bucket is the hard backstop.
const capEnv = Number(process.env.SEARCH_DAILY_CAP);
const CAP = Number.isFinite(capEnv) && capEnv > 0 ? Math.min(capEnv, 100) : 90;

export const searchCap = new SharedCap("youtube-search", CAP);
export const searchCache = new SharedCache<Track[]>("search", 24 * 60 * 60);
export const listCache = new SharedCache<Track[]>("playlist", 6 * 60 * 60, 100);

// ---- Puff (Gemini) ----------------------------------------------------------
// Counts calls to Gemini, not chat messages: simple commands cost nothing.
// The per-minute limiters below stay in memory: they only guard against bursts.
// Gemini's free-tier quota also resets at midnight Pacific time.
function intEnv(name: string, fallback: number, max: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback;
}

export const puffCap = new SharedCap("puff-gemini", intEnv("PUFF_DAILY_CAP", 200, 5000));
export const geminiRpm = new RateLimiter(intEnv("PUFF_RPM", 10, 60), 60_000);
export const puffPerIp = new RateLimiter(12, 60_000);

/** After Gemini itself answers 429, stay off it for a minute. */
export const geminiRest = { until: 0 };

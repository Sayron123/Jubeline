import { DailyCap, RateLimiter, TtlCache } from "./quota";
import type { Track } from "./types";

// Per-instance state. On Vercel each warm instance keeps its own copy, and the
// CDN cache headers on the routes cover repeated queries across instances.
// YouTube's own 100/day search bucket is the hard backstop.
const capEnv = Number(process.env.SEARCH_DAILY_CAP);
const CAP = Number.isFinite(capEnv) && capEnv > 0 ? Math.min(capEnv, 100) : 90;

export const searchCap = new DailyCap(CAP);
export const searchCache = new TtlCache<Track[]>(24 * 60 * 60 * 1000);
export const listCache = new TtlCache<Track[]>(6 * 60 * 60 * 1000, 100);

// ---- Puff (Gemini) ----------------------------------------------------------
// Counts calls to Gemini, not chat messages: simple commands cost nothing.
// Gemini's free-tier quota also resets at midnight Pacific time.
function intEnv(name: string, fallback: number, max: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback;
}

export const puffCap = new DailyCap(intEnv("PUFF_DAILY_CAP", 200, 5000));
export const geminiRpm = new RateLimiter(intEnv("PUFF_RPM", 10, 60), 60_000);
export const puffPerIp = new RateLimiter(12, 60_000);

/** After Gemini itself answers 429, stay off it for a minute. */
export const geminiRest = { until: 0 };

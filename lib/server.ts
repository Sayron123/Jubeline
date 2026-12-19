import { DailyCap, TtlCache } from "./quota";
import type { Track } from "./types";

// Per-instance state. On Vercel each warm instance keeps its own copy, and the
// CDN cache headers on the routes cover repeated queries across instances.
// YouTube's own 100/day search bucket is the hard backstop.
const capEnv = Number(process.env.SEARCH_DAILY_CAP);
const CAP = Number.isFinite(capEnv) && capEnv > 0 ? Math.min(capEnv, 100) : 90;

export const searchCap = new DailyCap(CAP);
export const searchCache = new TtlCache<Track[]>(24 * 60 * 60 * 1000);
export const listCache = new TtlCache<Track[]>(6 * 60 * 60 * 1000, 100);

import { RateLimiter } from "./quota.ts";
import { SharedCache, SharedCap } from "./store.ts";
import type { Who } from "../../features/auth/identity.ts";
import type { Track } from "./types";

const capEnv = Number(process.env.SEARCH_DAILY_CAP);
const CAP = Number.isFinite(capEnv) && capEnv > 0 ? Math.min(capEnv, 100) : 90;

function intEnv(name: string, fallback: number, max: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback;
}

export const searchCap = new SharedCap("youtube-search", CAP);
/** YouTube units for pasted video and playlist links. Google counts these apart from searches: 10,000 a day by default. */
export const linkCap = new SharedCap("youtube-links", intEnv("LINK_DAILY_CAP", 9000, 1_000_000));
export const searchCache = new SharedCache<Track[]>("search", 24 * 60 * 60);
export const listCache = new SharedCache<Track[]>("playlist", 6 * 60 * 60, 100);

export const puffCap = new SharedCap("puff-gemini", intEnv("PUFF_DAILY_CAP", 200, 5000));
export const geminiRpm = new RateLimiter(intEnv("PUFF_RPM", 10, 60), 60_000);
export const puffPerIp = new RateLimiter(12, 60_000);

export const geminiRest = { until: 0 };

const PER_PERSON = {
  search: { user: () => intEnv("SEARCH_USER_DAILY_CAP", 20, 100), guest: () => intEnv("SEARCH_GUEST_DAILY_CAP", 5, 100) },
  links: { user: () => intEnv("LINK_USER_DAILY_CAP", 400, 10_000), guest: () => intEnv("LINK_GUEST_DAILY_CAP", 100, 10_000) },
  puff: { user: () => intEnv("PUFF_USER_DAILY_CAP", 40, 5000), guest: () => intEnv("PUFF_GUEST_DAILY_CAP", 10, 5000) },
} as const;

const personCaps = new Map<string, SharedCap>();

export function personCap(kind: keyof typeof PER_PERSON, who: Who): SharedCap {
  const name = `${kind}:${who.key}`;
  let cap = personCaps.get(name);
  if (!cap) {
    if (personCaps.size > 5000) personCaps.clear();
    cap = new SharedCap(name, PER_PERSON[kind][who.kind]());
    personCaps.set(name, cap);
  }
  return cap;
}

export async function leftToday(kind: "search" | "puff", who: Who | null): Promise<number> {
  const global = await (kind === "search" ? searchCap : puffCap).remaining();
  return who ? Math.min(global, await personCap(kind, who).remaining()) : global;
}

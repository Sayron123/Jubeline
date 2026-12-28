import { RateLimiter } from "./quota.ts";
import { SharedCache, SharedCap } from "./store.ts";
import type { Who } from "../../features/auth/identity.ts";
import type { News } from "../../features/follow/news.ts";
import type { Track } from "./types";

function intEnv(name: string, fallback: number, max: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : fallback;
}

/** Google allows 100 searches a day by default. A few stay free, as a test copy may use the same key. */
export const searchCap = new SharedCap("youtube-search", intEnv("SEARCH_DAILY_CAP", 90, 1_000_000));
/** YouTube units for pasted video and playlist links. Google counts these apart from searches: 10,000 a day by default. */
export const linkCap = new SharedCap("youtube-links", intEnv("LINK_DAILY_CAP", 9000, 1_000_000));
/** YouTube lets apps keep results for at most 30 days. */
export const searchCache = new SharedCache<Track[]>("search", 7 * 24 * 60 * 60);
export const listCache = new SharedCache<Track[]>("playlist", 6 * 60 * 60, 100);
/** An artist with their newest videos, shared by everybody who follows them. */
export const artistCache = new SharedCache<News>("artist", 6 * 60 * 60);
/** Popular songs of a country, for the "Find a video" page. */
export const popularCache = new SharedCache<Track[]>("popular", 6 * 60 * 60);

export const puffCap = new SharedCap("puff-gemini", intEnv("PUFF_DAILY_CAP", 200, 5000));
export const geminiRpm = new RateLimiter(intEnv("PUFF_RPM", 10, 60), 60_000);
export const puffPerIp = new RateLimiter(12, 60_000);

export const geminiRest = { until: 0 };

const PER_PERSON = {
  search: { user: () => intEnv("SEARCH_USER_DAILY_CAP", 10, 100), guest: () => intEnv("SEARCH_GUEST_DAILY_CAP", 5, 100) },
  links: { user: () => intEnv("LINK_USER_DAILY_CAP", 400, 10_000), guest: () => intEnv("LINK_GUEST_DAILY_CAP", 100, 10_000) },
  /** Looking at saved songs again, 50 for each unit. */
  fresh: { user: () => intEnv("FRESH_USER_DAILY_CAP", 200, 10_000), guest: () => intEnv("FRESH_GUEST_DAILY_CAP", 100, 10_000) },
  /** The newest videos of artists: 2 for each one that nobody asked about lately, and 1 for each 10. A guest can
   *  pick about nine kinds of features/start/kinds.ts that nobody asked about lately. Kinds that somebody did are free. */
  artists: { user: () => intEnv("ARTIST_USER_DAILY_CAP", 300, 10_000), guest: () => intEnv("ARTIST_GUEST_DAILY_CAP", 150, 10_000) },
  puff: { user: () => intEnv("PUFF_USER_DAILY_CAP", 40, 5000), guest: () => intEnv("PUFF_GUEST_DAILY_CAP", 10, 5000) },
  live: { user: () => intEnv("PUFF_LIVE_USER_DAILY_CAP", 5, 100), guest: () => intEnv("PUFF_LIVE_GUEST_DAILY_CAP", 2, 100) },
  speak: { user: () => intEnv("PUFF_VOICE_USER_DAILY_CAP", 30, 1000), guest: () => intEnv("PUFF_VOICE_GUEST_DAILY_CAP", 10, 1000) },
  hum: { user: () => intEnv("HUM_USER_DAILY_CAP", 10, 1000), guest: () => intEnv("HUM_GUEST_DAILY_CAP", 3, 1000) },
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

/** While more than this share of everybody's searches is left, a signed-in person may use more than their usual number. */
const QUIET_SHARE = 0.5;

/** How many new searches a person may make today. Everybody with an account keeps the usual number on a busy day. */
async function searchLimit(kind: Who["kind"]): Promise<number> {
  const usual = PER_PERSON.search[kind]();
  if (kind === "guest") return usual;
  const quiet = (await searchCap.remaining()) > searchCap.cap * QUIET_SHARE;
  return quiet ? Math.max(usual, intEnv("SEARCH_USER_QUIET_DAILY_CAP", 30, 100)) : usual;
}

/** Counts one new YouTube search. Says which limit stopped it, or null when it may go on. */
export async function takeSearch(who: Who | null): Promise<"user_cap" | "cap" | null> {
  if (who && !(await personCap("search", who).take(await searchLimit(who.kind)))) return "user_cap";
  return (await searchCap.take()) ? null : "cap";
}

/** What Settings shows about searches. `everyone` is true when the searches that all people share run out before the person's own. */
export type SearchesLeft = { left: number; of: number | null; everyone: boolean; signedIn: number | null };

export async function searchesLeft(who: Who | null): Promise<SearchesLeft> {
  const shared = await searchCap.remaining();
  const of = who && (await searchLimit(who.kind));
  const own = who && (await personCap("search", who).remaining(of ?? 0));
  return {
    left: Math.min(shared, own ?? shared),
    of,
    everyone: own === null || shared < own,
    signedIn: who?.kind === "guest" ? await searchLimit("user") : null,
  };
}

export async function leftToday(kind: "search" | "puff" | "live", who: Who | null): Promise<number> {
  if (kind === "search") return (await searchesLeft(who)).left;
  const global = await (kind === "puff" ? puffCap : liveCap).remaining();
  return who ? Math.min(global, await personCap(kind, who).remaining()) : global;
}

/**
 * Live voice with Puff. Off unless PUFF_LIVE is "1", so merging this starts no costs.
 * The server enforces the switch, the daily caps, one session at a time and the time limit (through the token's expiry).
 * Releasing the microphone and ducking the music are up to the app.
 */
export const LIVE = {
  on: () => process.env.PUFF_LIVE === "1",
  model: () => (/^[\w.-]{3,60}$/.test(process.env.PUFF_LIVE_MODEL ?? "") ? (process.env.PUFF_LIVE_MODEL as string) : "gemini-live-1"),
  /** Longest session, in seconds. Google allows 15 minutes for audio without compression. */
  maxSeconds: () => intEnv("PUFF_LIVE_MAX_SECONDS", 180, 900),
} as const;

/** Voice sessions a day for everyone. 20 matches Google's free tier for gemini-live-1. */
export const liveCap = new SharedCap("puff-live", intEnv("PUFF_LIVE_DAILY_CAP", 20, 1000));
export const livePerIp = new RateLimiter(4, 60_000);

// One session at a time per person: a lock that lasts as long as the longest session, freed early by DELETE.
const liveLocks = new SharedCache<number>("live-lock", LIVE.maxSeconds() + 15, 2000);

/** Takes the person's voice lock. False while an earlier session may still be open. */
export async function takeLiveLock(who: Who, now = Date.now()): Promise<boolean> {
  // Read from the shared store: a Stop may have reached another server instance.
  const until = await liveLocks.getFresh(who.key);
  if (typeof until === "number" && until > now) return false;
  await liveLocks.set(who.key, now + (LIVE.maxSeconds() + 15) * 1000);
  return true;
}

export async function releaseLiveLock(who: Who): Promise<void> {
  await liveLocks.set(who.key, 0);
}

export const VOICE = {
  onForEveryone: () => process.env.PUFF_VOICE === "1",
  model: () =>
    /^[\w.-]{3,60}$/.test(process.env.PUFF_VOICE_MODEL ?? "")
      ? (process.env.PUFF_VOICE_MODEL as string)
      : "gemini-3.8-flash-lite-tts",
} as const;

export const voiceCap = new SharedCap("puff-speak", intEnv("PUFF_VOICE_DAILY_CAP", 100, 5000));
export const voicePerIp = new RateLimiter(12, 60_000);
export const voiceRest = { until: 0 };

/** Hum searches a day for everyone. Each one is a paid ACRCloud request after the trial, so the default is low. */
export const humCap = new SharedCap("hum", intEnv("HUM_DAILY_CAP", 50, 5000));
export const humPerIp = new RateLimiter(6, 60_000);
export const humRest = { until: 0 };

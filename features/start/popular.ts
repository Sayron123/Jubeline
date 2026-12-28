import type { Track } from "@/shared/lib/types";
import { parseVideos, type Snippet } from "../player/lib/youtube.ts";

/* YouTube's most popular music videos of a country, for somebody who has nothing in the queue. No browser code, so it
 * can be tested. app/api/popular uses it. */

/** How many songs to show. */
const SHOW = 10;

type Item = {
  id?: string;
  snippet?: Snippet & { liveBroadcastContent?: string };
  status?: { embeddable?: boolean; madeForKids?: boolean };
  contentDetails?: {
    regionRestriction?: { allowed?: string[]; blocked?: string[] };
    contentRating?: { ytRating?: string };
  };
};
export type Chart = { items?: Item[] };

/** The country code our host (Vercel) puts on a request, or the United States when there is none, as on a home server. */
export function countryOf(headers: Headers): string {
  const code = headers.get("x-vercel-ip-country") ?? "";
  return /^[A-Z]{2}$/.test(code) ? code : "US";
}

/**
 * The first songs that can play in this country, in YouTube's order. Videos made for kids are left out: they stay out
 * of History, so they are a poor start. The songs count as checked, so the player doesn't ask YouTube about them again.
 */
export function playable(json: Chart, country: string, checked: number): Track[] {
  const items = (json.items ?? []).filter(({ snippet, status, contentDetails }) => {
    const { allowed, blocked } = contentDetails?.regionRestriction ?? {};
    return (
      status?.embeddable !== false &&
      !status?.madeForKids &&
      (snippet?.liveBroadcastContent ?? "none") === "none" &&
      contentDetails?.contentRating?.ytRating !== "ytAgeRestricted" &&
      (!allowed || allowed.includes(country)) &&
      !blocked?.includes(country)
    );
  });
  return parseVideos({ items }).slice(0, SHOW).map((t) => ({ ...t, checked }));
}

/** Our server keeps an answer for 6 hours, so asking it more often than this rarely shows anything new. */
const KEEP_MS = 60 * 60 * 1000;
/** After a failure. The list is an extra, so nobody is told and nobody waits for it. */
const REST_MS = 5 * 60 * 1000;

/** Keeps the songs while the page is open, and loads them when somebody first looks. Null until the first answer. */
export function makePopular(ask: () => Promise<Track[]>, now = Date.now) {
  let songs: Track[] | null = null;
  let next = 0;
  const listeners = new Set<() => void>();
  const load = async () => {
    if (now() < next) return;
    next = Infinity;
    try {
      songs = await ask();
      next = now() + KEEP_MS;
    } catch {
      songs ??= [];
      next = now() + REST_MS;
    }
    listeners.forEach((tell) => tell());
  };
  return {
    get: () => songs,
    none: () => null,
    on(listener: () => void) {
      listeners.add(listener);
      void load();
      return () => void listeners.delete(listener);
    },
  };
}

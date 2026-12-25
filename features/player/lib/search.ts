import type { Who } from "../../auth/identity.ts";
import { personCap, searchCache, searchCap } from "../../../shared/lib/server.ts";
import type { Track } from "@/shared/lib/types";
import { YouTubeError, parseSearch, ytFetch } from "./youtube.ts";

export type SearchOutcome =
  | { ok: true; results: Track[]; cached: boolean }
  | { ok: false; reason: "bad_query" | "cap" | "user_cap" | "no_key" | "upstream" };

/** One YouTube search, or none when anyone searched for the same words lately. The cache never holds who asked. */
export async function searchTracks(raw: string, who: Who | null = null): Promise<SearchOutcome> {
  // NFC: a Mac may type "é" as two characters. Both ways must find the same saved results.
  const q = raw.normalize("NFC").trim().replace(/\s+/g, " ");
  if (q.length < 2 || q.length > 100) return { ok: false, reason: "bad_query" };

  const key = q.toLowerCase();
  const hit = await searchCache.get(key);
  if (hit) return { ok: true, results: hit, cached: true };

  if (who && !(await personCap("search", who).take())) return { ok: false, reason: "user_cap" };
  if (!(await searchCap.take())) return { ok: false, reason: "cap" };

  try {
    const json = await ytFetch<Parameters<typeof parseSearch>[0]>("search", {
      part: "snippet",
      type: "video",
      videoCategoryId: "10",
      videoEmbeddable: "true",
      maxResults: "10",
      q,
    });
    const results = parseSearch(json);
    // An empty answer may be a hiccup or a song that comes out tomorrow, so it is not kept for everyone.
    if (results.length) await searchCache.set(key, results);
    return { ok: true, results, cached: false };
  } catch (e) {
    if (e instanceof YouTubeError) {
      if (e.quota) {
        await searchCap.lock();
        return { ok: false, reason: "cap" };
      }
      if (e.status === 503) return { ok: false, reason: "no_key" };
    }
    return { ok: false, reason: "upstream" };
  }
}

/** Says that searches are used up, when they come back and what still works. */
export function usedUp(reason: "cap" | "user_cap", who: Who | null): string {
  const what = reason === "cap" ? "Today’s YouTube searches are used up for everyone." : "You used your YouTube searches for today.";
  const signIn = reason === "user_cap" && who?.kind === "guest" ? " Sign in for more." : "";
  return `${what} They come back at midnight Pacific time.${signIn} YouTube links and your library still work in the player.`;
}

import type { Who } from "../../auth/identity.ts";
import { personCap, searchCache, searchCap } from "../../../shared/lib/server.ts";
import type { Track } from "@/shared/lib/types";
import { YouTubeError, parseSearch, ytFetch } from "./youtube.ts";

export type SearchOutcome =
  | { ok: true; results: Track[]; cached: boolean }
  | { ok: false; reason: "bad_query" | "cap" | "user_cap" | "no_key" | "upstream" };

export async function searchTracks(raw: string, who: Who | null = null, own?: string | null): Promise<SearchOutcome> {
  const q = raw.trim().replace(/\s+/g, " ");
  if (q.length < 2 || q.length > 100) return { ok: false, reason: "bad_query" };

  const key = q.toLowerCase();
  const hit = !own && (await searchCache.get(key));
  if (hit) return { ok: true, results: hit, cached: true };

  if (!own && who && !(await personCap("search", who).take())) return { ok: false, reason: "user_cap" };
  if (!own && !(await searchCap.take())) return { ok: false, reason: "cap" };

  try {
    const json = await ytFetch<Parameters<typeof parseSearch>[0]>(
      "search",
      {
        part: "snippet",
        type: "video",
        videoCategoryId: "10",
        videoEmbeddable: "true",
        maxResults: "10",
        q,
      },
      own,
    );
    const results = parseSearch(json);
    if (!own) await searchCache.set(key, results);
    return { ok: true, results, cached: false };
  } catch (e) {
    if (e instanceof YouTubeError) {
      if (e.quota) {
        if (!own) await searchCap.lock();
        return { ok: false, reason: "cap" };
      }
      if (e.status === 503) return { ok: false, reason: "no_key" };
    }
    return { ok: false, reason: "upstream" };
  }
}

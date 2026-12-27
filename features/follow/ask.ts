import { useCallback, useRef, useSyncExternalStore } from "react";
import { authHeaders } from "@/features/auth/headers";
import { inLocalTime } from "@/shared/lib/quota";
import { api } from "@/shared/lib/site";
import type { Track } from "@/shared/lib/types";
import { makeFeed, NOTHING, type Answer, type Feed } from "./feed";
import type { News } from "./news";

/** One for the whole visit, so going back to the page shows the videos at once. */
const feed = makeFeed(async (ids) => {
  const res = await api("/api/artists?ids=" + ids.join(","), { headers: await authHeaders() });
  const body = (await res.json().catch(() => ({}))) as Partial<Answer>;
  const message = body.message && inLocalTime(body.message);
  if (!res.ok || !Array.isArray(body.results)) throw new Error(message);
  return { results: body.results, message };
});

/**
 * The newest videos of these artists, loaded while the page that uses this is on screen.
 * @param onNews - gets everything known so far, for the artists' names and pictures
 */
export function useNews(ids: string[], onNews: (news: News[]) => void): Feed & { again: () => void } {
  const live = useRef(onNews);
  live.current = onNews;
  const key = ids.join(",");
  const watch = useCallback(
    (seen: () => void) => {
      const tell = () => live.current([...feed.get().news.values()]);
      const off = feed.on(() => {
        seen();
        tell();
      });
      tell();
      if (key) void feed.want(key.split(","));
      return off;
    },
    [key],
  );
  const state = useSyncExternalStore(watch, feed.get, () => NOTHING);
  return { ...state, again: () => void feed.want(ids) };
}

/** A song with its channel, for songs saved before Jubeline kept it. Null when YouTube has no answer. */
export async function lookUp(id: string): Promise<Track | null> {
  try {
    const res = await api("/api/video/fresh?ids=" + id, { headers: await authHeaders() });
    const body = (await res.json()) as { results?: Track[] };
    return (res.ok && body.results?.[0]) || null;
  } catch {
    return null;
  }
}

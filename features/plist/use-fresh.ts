import { useCallback, useRef, useSyncExternalStore } from "react";
import { authHeaders } from "@/features/auth/headers";
import { api } from "@/shared/lib/site";
import type { Track } from "@/shared/lib/types";
import { due, newest, uneven, type Songs } from "./fresh";

/** Lets a change settle, and leaves room between two batches. */
const WAIT_MS = 2000;
/** After a failed request, or when the day's units are gone. */
const REST_MS = 60 * 60 * 1000;

const nothing = () => null;

let busy = false;
let restUntil = 0;

/**
 * Asks YouTube again for saved songs whose details are too old, 50 at a time and in the background (the rules in
 * ./fresh.ts). It looks again whenever the saved songs change.
 * @param songs - null while they are still loading
 * @param apply - gets the newest details of songs. It must read the saved songs live.
 */
export function useFresh(songs: Songs | null, apply: (known: Map<string, Track>) => void) {
  const live = useRef({ songs, apply });
  live.current = { songs, apply };

  const watch = useCallback(() => {
    if (!songs) return () => {};
    const timer = setTimeout(run, WAIT_MS);
    return () => clearTimeout(timer);

    async function run() {
      const now = live.current.songs;
      if (!now || busy) return;
      if (uneven(now)) return live.current.apply(newest(now));
      if (Date.now() < restUntil) return;
      const ids = due(now, Date.now());
      if (!ids.length) return;
      busy = true;
      try {
        const res = await api("/api/video/fresh?ids=" + ids.join(","), { headers: await authHeaders() });
        const body = res.ok ? ((await res.json()) as { results?: Track[] }) : null;
        if (!body?.results?.length) throw new Error("No details");
        busy = false;
        live.current.apply(new Map(body.results.map((t) => [t.id, t])));
      } catch {
        restUntil = Date.now() + REST_MS;
      } finally {
        busy = false;
      }
    }
    // A change in any list looks again. The songs themselves are read through `live`.
  }, [songs?.queue, songs?.playlists, songs?.likes, songs?.history]);
  useSyncExternalStore(watch, nothing, nothing);
}

import { useState } from "react";
import { authHeaders } from "@/features/auth/headers";
import { inLocalTime } from "@/shared/lib/quota";
import { api } from "@/shared/lib/site";
import type { Track } from "@/shared/lib/types";
import { aged, ownChannels, sameName } from "./own";

export type Seek = {
  artist: string;
  /** The "- Topic" channel it is for, when known. */
  from?: string;
  /** A song of each channel to choose from. Null while YouTube is asked. */
  found: Track[] | null;
  /** Why YouTube could not be asked. */
  problem?: string;
};

/**
 * Looks for the own channel of an artist whose song came from a "- Topic" channel. Songs that are here already are looked
 * through first, as asking YouTube costs one of the day's searches.
 */
export function useOwn(known: () => Track[]) {
  const [seek, setSeek] = useState<Seek | null>(null);
  const start = async (artist: string, from?: string) => {
    const near = ownChannels(artist, known());
    if (near.some((t) => sameName(artist, t.channel))) return setSeek({ artist, from, found: near });
    setSeek({ artist, from, found: null });
    let end: Seek;
    try {
      const res = await api("/api/search?q=" + encodeURIComponent(artist), { headers: await authHeaders() });
      const body = (await res.json()) as { results?: Track[]; message?: string };
      end = res.ok
        ? { artist, from, found: ownChannels(artist, [...(body.results ?? []).map((t) => aged(t)), ...near]) }
        : { artist, from, found: near, problem: inLocalTime(body.message ?? "Something went wrong.") };
    } catch {
      end = { artist, from, found: near, problem: "You look offline. Try again." };
    }
    // Not when it was closed, or opened for somebody else, in the meantime.
    setSeek((now) => (now?.artist === artist && !now.found ? end : now));
  };
  return { seek, start, close: () => setSeek(null) };
}

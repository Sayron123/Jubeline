import { useState, type FormEvent, type ReactNode } from "react";
import { Search } from "lucide-react";
import { authHeaders } from "@/features/auth/headers";
import { parsePlaylistId, parseVideoId } from "@/features/player/lib/youtube";
import { api } from "@/shared/lib/site";
import type { Track } from "@/shared/lib/types";
import { Btn, Icn } from "@/shared/ui";
import { TrackRow } from "./row";

type Found = { tracks: Track[]; kind: "search" | "playlist" | "video" };

/** Song search by text, video link or playlist link. It runs on submit only: YouTube searches are limited per day. */
export function useSearch(notify: (msg: string) => void) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);

  const run = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || busy) return;
    const list = parsePlaylistId(q);
    const vid = list ? null : parseVideoId(q);
    const url = list
      ? `/api/playlist?list=${encodeURIComponent(list)}`
      : vid
        ? `/api/video?v=${encodeURIComponent(vid)}`
        : `/api/search?q=${encodeURIComponent(q)}`;
    setBusy(true);
    notify("");
    try {
      const res = await api(url, { headers: await authHeaders() });
      const body = await res.json();
      setRemaining(typeof body.remaining === "number" ? body.remaining : null);
      if (!res.ok) {
        setFound(null);
        notify(body.message ?? "Something went wrong.");
        return;
      }
      const tracks: Track[] = body.results;
      setFound({ tracks, kind: list ? "playlist" : vid ? "video" : "search" });
      if (tracks.length === 0) notify("No songs found.");
    } catch (err) {
      notify(
        err instanceof Error && err.message === "Personal API keys require HTTPS."
          ? err.message
          : "You look offline. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    setQuery("");
    setFound(null);
    setRemaining(null);
  };

  return { query, setQuery, busy, found, remaining, run, clear };
}

type FormProps = {
  find: Pick<ReturnType<typeof useSearch>, "query" | "setQuery" | "busy" | "run">;
  label?: string;
  placeholder?: string;
  /** More buttons beside Search. */
  children?: ReactNode;
};

export function SearchForm({ find, label = "Search", placeholder = "Song, artist or YouTube link", children }: FormProps) {
  return (
    <form onSubmit={find.run} className="row">
      <input
        type="search"
        value={find.query}
        onChange={(e) => find.setQuery(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        maxLength={200}
      />
      <button type="submit" className="btn solid" aria-label="Find songs" disabled={find.busy}>
        {find.busy ? "…" : <Icn icon={Search} />}
      </button>
      {children}
    </form>
  );
}

type FinderProps = {
  label: string;
  notify: (msg: string) => void;
  /** Button for every result at once. Only shown for a playlist link. */
  all: (tracks: Track[]) => ReactNode;
  /** Buttons for one result. */
  children: (t: Track) => ReactNode;
};

/** Search inside another list. The results stay open, so several songs can be added in a row. */
export function Finder({ label, notify, all, children }: FinderProps) {
  const find = useSearch(notify);
  const tracks = find.found?.tracks ?? [];
  return (
    <section className="finder" aria-label={label}>
      <SearchForm find={find} label={label} placeholder="Add songs: name, artist or link" />
      {find.remaining !== null && <p className="hint">{find.remaining} searches left today</p>}
      {tracks.length > 0 && (
        <>
          <div className="row finder-head">
            <strong>Results</strong>
            {find.found?.kind === "playlist" && all(tracks)}
            <Btn onClick={find.clear}>Close results</Btn>
          </div>
          <ul className="list">
            {tracks.map((t, i) => (
              <li key={`${t.id}-${i}`}>
                <TrackRow t={t}>{children(t)}</TrackRow>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

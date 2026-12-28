import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Search } from "lucide-react";
import { authHeaders } from "@/features/auth/headers";
import { api } from "@/shared/lib/site";
import { inLocalTime } from "@/shared/lib/quota";
import type { Track } from "@/shared/lib/types";
import { Btn, Icn } from "@/shared/ui";
import { foundText, holdFor, plan } from "./find";
import { TrackRow } from "./row";

type Found = { tracks: Track[]; kind: "search" | "playlist" | "video"; query: string };

/**
 * Song search by text, video link or playlist link. It runs on submit only: YouTube searches are limited per day.
 *
 * @param worked - hears the words of a search that found something. Not called for a link.
 */
export function useSearch(notify: (msg: string) => void, worked?: (query: string) => void) {
  const [query, setQuery] = useState("");
  /** What the loader says while a search runs. */
  const [seeking, setSeeking] = useState<string | null>(null);
  /** What a screen reader hears about the last search. */
  const [said, setSaid] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  // Set at once, unlike state: a second press must not spend a second search.
  const running = useRef(false);
  const busy = seeking !== null;

  /** Puts this text in the field and searches for it. */
  const go = async (text: string) => {
    const q = text.trim();
    if (!q || running.current) return;
    running.current = true;
    setQuery(text);
    const { url, kind, label } = plan(q);
    const started = Date.now();
    setSeeking(label);
    setSaid("Searching");
    notify("");
    // The old results stay in state and only hide, so they come back when the answer never arrives.
    let show: () => void;
    try {
      const res = await api(url, { headers: await authHeaders() });
      const body = await res.json();
      const tracks: Track[] = res.ok ? body.results : [];
      const count = tracks.length;
      show = () => {
        setRemaining(typeof body.remaining === "number" ? body.remaining : null);
        setSaid(foundText(count));
        setFound(res.ok ? { tracks, kind, query: q } : null);
        if (!res.ok) notify(inLocalTime(body.message ?? "Something went wrong."));
        else if (count === 0) notify("No songs found.");
        else if (kind === "search") worked?.(q);
      };
    } catch {
      show = () => {
        setSaid("");
        notify("You look offline. Try again.");
      };
    }
    await new Promise((r) => setTimeout(r, holdFor(Date.now() - started)));
    show();
    setSeeking(null);
    running.current = false;
  };
  const run = (e: FormEvent) => {
    e.preventDefault();
    return go(query);
  };

  const clear = () => {
    setQuery("");
    setSaid("");
    setFound(null);
    setRemaining(null);
  };

  return { query, setQuery, busy, seeking, said, found, remaining, go, run, clear };
}

/** The loader in the place of the results. It is of one family with the hum search's circle. */
export function Seeking({ label }: { label: string }) {
  return (
    // The status in SearchForm speaks for it.
    <div className="seeking" aria-hidden="true">
      <div className="hum-orb">
        <i />
        <span className="bars">
          <b />
          <b />
          <b />
          <b />
        </span>
      </div>
      <p>{label}</p>
    </div>
  );
}

type FormProps = {
  find: Pick<ReturnType<typeof useSearch>, "query" | "setQuery" | "busy" | "said" | "run">;
  label?: string;
  placeholder?: string;
  /** More buttons beside Search. */
  children?: ReactNode;
};

export function SearchForm({ find, label = "Search", placeholder = "Song, artist or YouTube link", children }: FormProps) {
  return (
    <>
      <form onSubmit={find.run} className="row find-form">
        <input
          type="search"
          value={find.query}
          onChange={(e) => find.setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label={label}
          maxLength={200}
          autoComplete="off"
        />
        <button type="submit" className="btn solid" aria-label="Find songs" disabled={find.busy}>
          <Icn icon={Search} />
        </button>
        {children}
      </form>
      {/* Always there, so that every change is read out once. */}
      <p className="sr-only" role="status">
        {find.said}
      </p>
    </>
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
      {find.seeking !== null ? (
        <Seeking label={find.seeking} />
      ) : (
        <div className="seek-results">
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
        </div>
      )}
    </section>
  );
}

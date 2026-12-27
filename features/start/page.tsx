import { useSyncExternalStore } from "react";
import { ListMusic, Play, Shuffle } from "lucide-react";
import { authHeaders } from "@/features/auth/headers";
import { useNews } from "@/features/follow/ask";
import { ago } from "@/features/follow/news";
import { api } from "@/shared/lib/site";
import type { HistoryItem, Track } from "@/shared/lib/types";
import { Btn, Icn } from "@/shared/ui";
import Credit from "@/shared/ui/credit";
import { from, KEY, newSongs, often, played, readKinds } from "./find";
import { KINDS } from "./kinds";
import { makePopular } from "./popular";

/** One for the whole visit, so the list is there at once when the page opens again. */
const popular = makePopular(async () => {
  const res = await api("/api/popular", { headers: await authHeaders() });
  const body = (await res.json()) as { results?: Track[] };
  if (!res.ok || !Array.isArray(body.results)) throw new Error("No popular songs");
  return body.results;
});

/** The chosen kinds of music. A choice that can't be saved still holds until the page is closed. */
const kinds = (() => {
  const none: string[] = [];
  let now: string[] | undefined;
  const listeners = new Set<() => void>();
  const read = () => {
    try {
      return readKinds(localStorage.getItem(KEY));
    } catch {
      return none;
    }
  };
  return {
    get: () => (now ??= read()),
    none: () => none,
    on(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    toggle(id: string) {
      const had = this.get();
      now = had.includes(id) ? had.filter((k) => k !== id) : [...had, id];
      try {
        localStorage.setItem(KEY, JSON.stringify(now));
      } catch {}
      listeners.forEach((tell) => tell());
    },
  };
})();

const ignore = () => {};

type RowProps = {
  title: string;
  songs: { track: Track; note: string }[];
  ready: boolean;
  onStart: (tracks: Track[]) => void;
  /** What shows in place of songs. */
  empty?: string;
};

/** Songs as pictures: one row that scrolls sideways, or a grid where there is room. */
function Row({ title, songs, ready, onStart, empty }: RowProps) {
  if (!songs.length && !empty) return null;
  const tracks = songs.map((s) => s.track);
  return (
    <section className="find-row" aria-label={title}>
      <h3>{title}</h3>
      {songs.length ? (
        <ul>
          {songs.map(({ track, note }, i) => (
            <li key={track.id}>
              <button type="button" aria-label={`Start ${track.title}`} title={track.title} disabled={!ready} onClick={() => onStart(from(tracks, i))}>
                <img src={track.thumb} alt="" width={160} height={90} loading="lazy" decoding="async" />
                <strong>{track.title}</strong>
                <small>{note}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint" role="status">
          {empty}
        </p>
      )}
    </section>
  );
}

type Props = {
  ready: boolean;
  plays: HistoryItem[];
  /** The song left from the last visit, while nothing is started, and how many songs are in the queue with it. */
  last?: { track: Track; songs: number };
  onContinue: () => void;
  /** Starts the first song, with the others after it. */
  onStart: (tracks: Track[]) => void;
  /** Home on a phone, which has no other title or YouTube mark while nothing plays. */
  home?: boolean;
};

/** Songs to choose from: by the kinds of music somebody likes, by what they play, and what is popular. */
export default function FindPage({ ready, plays, last, onContinue, onStart, home }: Props) {
  const chosen = useSyncExternalStore(kinds.on, kinds.get, kinds.none);
  const hits = useSyncExternalStore(popular.on, popular.get, popular.none);
  const likes = KINDS.filter((k) => chosen.includes(k.id));
  const mine = played(plays);
  const { news, busy, problem, again } = useNews([...new Set([...likes.flatMap((k) => k.artists.map(([, id]) => id)), ...mine])], ignore);

  const of = (ids: readonly string[], heard?: ReadonlySet<string>) => newSongs(ids.flatMap((id) => news.get(id) ?? []), heard);
  const rows = likes.map((k) => ({ kind: k, songs: of(k.artists.map(([, id]) => id)) }));
  const recent = of(mine, new Set(plays.map((h) => h.track.id)));
  const liked = rows.flatMap((r) => r.songs.map((v) => v.track));
  const pool = liked.length ? liked : hits;
  const card = (track: Track) => ({ track, note: track.channel });

  return (
    <div className="find">
      {home && (
        <header className="credited">
          <h2>Find a song</h2>
          <Credit />
        </header>
      )}
      {last && (
        <button type="button" className="find-last" aria-label={`Continue ${last.track.title}`} disabled={!ready} onClick={onContinue}>
          <img src={last.track.thumb} alt="" width={124} height={70} />
          <span>
            <small>Continue</small>
            <strong>{last.track.title}</strong>
            <small>
              {last.track.channel}
              {last.songs > 1 && (
                <>
                  {" · "}
                  <Icn icon={ListMusic} size={12} /> {last.songs} in the queue
                </>
              )}
            </small>
          </span>
          <i>
            <Icn icon={Play} size={18} />
          </i>
        </button>
      )}
      <section className="find-kinds" aria-labelledby="find-kinds">
        <div>
          <h3 id="find-kinds">What do you like?</h3>
          <Btn
            className="solid"
            title={liked.length ? "Start a new song from what you like" : "Start a popular song"}
            disabled={!ready || !pool.length}
            onClick={() => onStart(from(pool, Math.floor(Math.random() * pool.length)))}
          >
            <Icn icon={Shuffle} size={16} /> Surprise me
          </Btn>
        </div>
        <ul>
          {KINDS.map(({ id, name }) => (
            <li key={id}>
              <button
                type="button"
                aria-pressed={chosen.includes(id)}
                onClick={() => kinds.toggle(id)}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
        {!likes.length && <p className="hint">Pick one or more to see their newest songs.</p>}
      </section>
      {problem && !busy && (
        <div className="find-problem">
          <p className="hint" role="status">
            {problem}
          </p>
          <Btn onClick={again}>Try again</Btn>
        </div>
      )}
      {rows.map(({ kind, songs }) => (
        <Row
          key={kind.id}
          title={`New in ${kind.name}`}
          songs={songs.map((v) => ({ track: v.track, note: ago(v.at) }))}
          empty={busy ? "Loading new songs…" : problem ? undefined : "No new songs right now."}
          {...{ ready, onStart }}
        />
      ))}
      <Row title="You play these a lot" songs={often(plays).map(card)} {...{ ready, onStart }} />
      <Row title="New from artists you play" songs={recent.map((v) => ({ track: v.track, note: `${v.track.channel} · ${ago(v.at)}` }))} {...{ ready, onStart }} />
      <Row title="Popular right now" songs={hits.map(card)} {...{ ready, onStart }} />
    </div>
  );
}

import { useSyncExternalStore } from "react";
import { ListMusic, Play, Shuffle, TrendingUp } from "lucide-react";
import { authHeaders } from "@/features/auth/headers";
import { useNews } from "@/features/follow/ask";
import { ago } from "@/features/follow/news";
import { api } from "@/shared/lib/site";
import type { HistoryItem, Track } from "@/shared/lib/types";
import { Btn, Icn } from "@/shared/ui";
import Credit from "@/shared/ui/credit";
import { from, newSongs, often, played } from "./find";
import { KINDS } from "./kinds";
import KindsPick from "./kinds-pick";
import { makePopular } from "./popular";
import { useChosen } from "./use-chosen";

/** One for the whole visit, so the list is there at once when the page opens again. */
const popular = makePopular(async () => {
  const res = await api("/api/popular", { headers: await authHeaders() });
  const body = (await res.json()) as { results?: Track[] };
  if (!res.ok || !Array.isArray(body.results)) throw new Error("No popular songs");
  return body.results;
});

const ignore = () => {};

type RowProps = {
  title: string;
  songs: { track: Track; note: string }[] | null;
  ready: boolean;
  onStart: (tracks: Track[]) => void;
  /** What shows in place of songs. */
  empty?: string;
  /** The first row of the page: larger pictures, and always one line. Null songs are still loading. */
  top?: boolean;
};

/** Songs as pictures: one row that scrolls sideways, or a grid where there is room. */
function Row({ title, songs, ready, onStart, empty, top }: RowProps) {
  const look = top ? "find-row find-top" : "find-row";
  const name = (
    <h3>
      {top && <Icn icon={TrendingUp} size={20} />}
      {title}
    </h3>
  );
  // As tall as the songs, so that nothing moves away from under a finger when they arrive.
  if (!songs)
    return (
      <section className={look} aria-label={title} aria-busy>
        {name}
        <ul inert>
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="find-wait">
              <i />
              <strong>&nbsp;</strong>
              <small>&nbsp;</small>
            </li>
          ))}
        </ul>
      </section>
    );
  if (!songs.length && !empty) return null;
  const tracks = songs.map((s) => s.track);
  return (
    <section className={look} aria-label={title}>
      {name}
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

/** Videos to choose from: what is trending, the kinds somebody likes, and what they play. */
export default function FindPage({ ready, plays, last, onContinue, onStart, home }: Props) {
  const chosen = useChosen();
  const hits = useSyncExternalStore(popular.on, popular.get, popular.none);
  const likes = KINDS.filter((k) => chosen.includes(k.id));
  const mine = played(plays);
  const { news, busy, problem, again } = useNews([...new Set([...likes.flatMap((k) => k.artists.map(([, id]) => id)), ...mine])], ignore);

  const of = (ids: readonly string[], heard?: ReadonlySet<string>) => newSongs(ids.flatMap((id) => news.get(id) ?? []), heard);
  const rows = likes.map((k) => ({ kind: k, songs: of(k.artists.map(([, id]) => id)) }));
  const recent = of(mine, new Set(plays.map((h) => h.track.id)));
  const liked = rows.flatMap((r) => r.songs.map((v) => v.track));
  const pool = liked.length ? liked : (hits ?? []);
  const card = (track: Track) => ({ track, note: track.channel });

  return (
    <div className="find">
      {home && (
        <header className="credited">
          <h2>Find a video</h2>
          <Credit />
        </header>
      )}
      <Row top title="Trending music" songs={hits && hits.map(card)} {...{ ready, onStart }} />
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
      <KindsPick>
        <Btn
          className="solid"
          title={liked.length ? "Start something new from what you like" : "Start a popular song"}
          disabled={!ready || !pool.length}
          onClick={() => onStart(from(pool, Math.floor(Math.random() * pool.length)))}
        >
          <Icn icon={Shuffle} size={16} /> Surprise me
        </Btn>
      </KindsPick>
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
          empty={busy ? "Loading new videos…" : problem ? undefined : "No new videos right now."}
          {...{ ready, onStart }}
        />
      ))}
      <Row title="You play these a lot" songs={often(plays).map(card)} {...{ ready, onStart }} />
      <Row title="New from channels you play" songs={recent.map((v) => ({ track: v.track, note: `${v.track.channel} · ${ago(v.at)}` }))} {...{ ready, onStart }} />
    </div>
  );
}

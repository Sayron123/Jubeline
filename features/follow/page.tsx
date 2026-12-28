import { useState, type ReactNode } from "react";
import { UserRound } from "lucide-react";
import { Songs } from "@/features/queue/phone-row";
import type { Follow, Track } from "@/shared/lib/types";
import { Btn, Icn } from "@/shared/ui";
import { useNews } from "./ask";
import { ago, together, topicOf, type News } from "./news";

type Props = {
  /** The artists the person follows. */
  list: Follow[];
  ready: boolean;
  /** A song with its buttons, as in the other lists. */
  row: (t: Track, note: string) => ReactNode;
  start: (tracks: Track[]) => void;
  add: (tracks: Track[]) => void;
  onNews: (news: News[]) => void;
  unfollow: (artist: Follow) => void;
  search: () => void;
  /** Looks for the own channel of an artist followed through a "- Topic" channel. */
  seek: (name: string, topicId: string) => void;
};

/** Followed artists, and their newest videos together or of the chosen one. */
export default function FollowingPage({ list, ready, row, start, add, onNews, unfollow, search, seek }: Props) {
  const [pick, setPick] = useState("");
  const artists = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  const { news, busy, problem, again } = useNews(artists.map((f) => f.id), onNews);

  if (!list.length)
    return (
      <div className="panel no-artists">
        <p className="hint">You don’t follow anyone yet. Start a song and press Follow next to the artist’s name. Their newest videos show up here.</p>
        <Btn className="solid" onClick={search}>
          Search
        </Btn>
      </div>
    );

  const nameOf = (f: Follow) => f.name || (news.has(f.id) ? "Not on YouTube anymore" : "Artist");
  const chosen = artists.find((f) => f.id === pick);
  const videos = together((chosen ? [chosen] : artists).flatMap((f) => news.get(f.id) ?? []));
  const tracks = videos.map((v) => v.track);
  const topic = chosen && topicOf(chosen.name);
  return (
    <div className="panel">
      <ul className="artists" aria-label="Artists you follow">
        {artists.map((f) => (
          <li key={f.id}>
            <button type="button" aria-pressed={f === chosen} title={nameOf(f)} onClick={() => setPick(f === chosen ? "" : f.id)}>
              {f.thumb ? <img src={f.thumb} alt="" width={64} height={64} loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <i><Icn icon={UserRound} size={26} /></i>}
              <span>{nameOf(f)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="artist-head">
        <h3>{chosen ? nameOf(chosen) : "New videos"}</h3>
        {chosen && <Btn onClick={() => unfollow(chosen)}>Unfollow</Btn>}
      </div>
      {tracks.length > 0 && (
        <div className="row">
          <Btn className="solid" disabled={!ready} onClick={() => start(tracks)}>
            Start all
          </Btn>
          <Btn onClick={() => add(tracks)}>Add all to queue</Btn>
        </div>
      )}
      {busy ? (
        <p className="hint" role="status">
          Loading new videos…
        </p>
      ) : problem ? (
        <div className="artist-head">
          <p className="hint" role="status">
            {problem}
          </p>
          <Btn onClick={again}>Try again</Btn>
        </div>
      ) : topic && !tracks.length ? (
        <div className="artist-head">
          <p className="hint">YouTube gives no list of new videos for this channel. Follow {topic}’s own channel instead.</p>
          <Btn onClick={() => seek(topic, chosen.id)}>Search</Btn>
        </div>
      ) : (
        !tracks.length && <p className="hint">{chosen ? "This artist has no videos that can play here." : "No videos that can play here yet."}</p>
      )}
      <Songs key={pick} items={videos}>
        {(v) => <li key={v.track.id}>{row(v.track, ago(v.at))}</li>}
      </Songs>
    </div>
  );
}

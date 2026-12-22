import type { ReactNode } from "react";
import type { Track } from "@/shared/lib/types";
import { Btn } from "@/shared/ui";

type RowProps = {
  t: Track;
  note?: string;
  /** Sits at the end of the title line. */
  corner?: ReactNode;
  /** The buttons under the song. */
  children: ReactNode;
};

export function TrackRow({ t, note, corner, children }: RowProps) {
  return (
    <div className="track">
      <img src={t.thumb} alt="" width={56} height={42} loading="lazy" />
      <div className="info">
        <span className="t" title={t.title}>
          {t.title}
        </span>
        <span className="c">{t.channel}</span>
        {note && <span className="c">{note}</span>}
      </div>
      {corner}
      <div className="acts">{children}</div>
    </div>
  );
}

export type SongActions = {
  ready: boolean;
  start: (t: Track) => void;
  queue: (t: Track) => void;
  save: (t: Track) => void;
};

/** The same three buttons for a song in Search, Likes and History. */
export function SongActs({ t, ready, start, queue, save }: SongActions & { t: Track }) {
  return (
    <>
      <Btn className="solid" onClick={() => start(t)} disabled={!ready} aria-label={`Start ${t.title}`}>
        Start
      </Btn>
      <Btn onClick={() => queue(t)} aria-label={`Add to queue: ${t.title}`}>
        Add to queue
      </Btn>
      <Btn onClick={() => save(t)} aria-label={`Add to playlist: ${t.title}`}>
        Add to playlist
      </Btn>
    </>
  );
}

import { useDeferredValue, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Ellipsis, FolderPlus, ListPlus, Trash2, X } from "lucide-react";
import type { Track } from "@/shared/lib/types";
import { Btn, Icn } from "@/shared/ui";
import { usePhone } from "@/shared/hooks/phone";
import type { SongActions } from "./row";

/**
 * How many rows of a list to draw. A page opens with the first screenful, and React adds the rest in small steps
 * that a press can interrupt. An old phone needs half a second for 200 songs at once.
 */
const useRows = (count: number) => useDeferredValue(count, Math.min(count, 12));

/** The list in Liked and History. A PC draws all of it at once. */
export function Songs<T>({ items, children }: { items: T[]; children: (item: T) => ReactNode }) {
  const phone = usePhone();
  const rows = useRows(items.length);
  return <ul className="list">{(phone ? items.slice(0, rows) : items).map(children)}</ul>;
}

type SongProps = { t: Track; note?: string; ready: boolean; current?: boolean; onStart: () => void; children: ReactNode };

/** A song on a phone: press it to start it. Its buttons, 44px wide each, are under the title, beside the channel. */
function Song({ t, note, ready, current, onStart, children }: SongProps) {
  return (
    <div className="song">
      <button type="button" className="song-go" aria-label={`Start ${t.title}`} aria-current={current || undefined} disabled={!ready} onClick={onStart}>
        <img src={t.thumb} alt="" width={124} height={70} loading="lazy" decoding="async" />
        <span className="info">
          <span className="t">{t.title}</span>
          <span className="by">
            <span className="c">{t.channel}</span>
            {note && <span className="c">{note}</span>}
          </span>
        </span>
      </button>
      <div className="song-acts">{children}</div>
    </div>
  );
}

/** A song in Search, Liked and History. */
export function PhoneSong({ t, note, corner, songs }: { t: Track; note?: string; corner?: ReactNode; songs: SongActions }) {
  return (
    <Song t={t} note={note} ready={songs.ready} onStart={() => songs.start(t)}>
      {corner}
      <button type="button" className="tool" title="Add to queue" aria-label={`Add to queue: ${t.title}`} onClick={() => songs.queue(t)}>
        <Icn icon={ListPlus} />
      </button>
      <button type="button" className="tool" title="Add to playlist" aria-label={`Add to playlist: ${t.title}`} onClick={() => songs.save(t)}>
        <Icn icon={FolderPlus} />
      </button>
    </Song>
  );
}

type SortableProps = {
  tracks: Track[];
  /** The song that is loaded, or -1. */
  cur?: number;
  ready: boolean;
  onStart: (i: number) => void;
  onMove: (i: number, to: number) => void;
  onRemove: (i: number) => void;
  /** Adds one song to a playlist. */
  onSave?: (t: Track) => void;
};

/** The queue or a playlist on a phone. The buttons to move, save and remove a song open under it, one song at a time. */
export function PhoneSortable({ tracks, cur = -1, ready, onStart, onMove, onRemove, onSave }: SortableProps) {
  const rows = useRows(tracks.length);
  const [more, setMore] = useState(-1);
  const shift = (i: number, to: number) => {
    onMove(i, to);
    setMore(to);
  };
  // A song keeps its key when it moves, so the focus stays on the button that moved it. Old lists can hold a song twice.
  const seen = new Set<string>();
  return (
    <ol className="list">
      {tracks.slice(0, rows).map((t, i) => {
        const key = seen.has(t.id) ? `${t.id}-${i}` : t.id;
        seen.add(t.id);
        const open = more === i;
        return (
          <li key={key} className={i === cur ? "cur" : ""}>
            <Song t={t} ready={ready} current={i === cur} onStart={() => onStart(i)}>
              <button type="button" className="tool" title="More" aria-label={`More for ${t.title}`} aria-expanded={open} onClick={() => setMore(open ? -1 : i)}>
                <Icn icon={open ? X : Ellipsis} />
              </button>
            </Song>
            {open && (
              <div className="song-more">
                <Btn disabled={!i} onClick={() => shift(i, i - 1)}>
                  <Icn icon={ArrowUp} size={16} /> Up
                </Btn>
                <Btn disabled={i === tracks.length - 1} onClick={() => shift(i, i + 1)}>
                  <Icn icon={ArrowDown} size={16} /> Down
                </Btn>
                {onSave && (
                  <Btn onClick={() => onSave(t)}>
                    <Icn icon={FolderPlus} size={16} /> Add to playlist
                  </Btn>
                )}
                <Btn
                  onClick={() => {
                    setMore(-1);
                    onRemove(i);
                  }}
                >
                  <Icn icon={Trash2} size={16} /> Remove
                </Btn>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

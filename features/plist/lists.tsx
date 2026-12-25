import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Folder, Pencil, Trash2, X } from "lucide-react";
import { Btn, Inp, Icn } from "@/shared/ui";
import { move } from "@/features/queue/queue";
import { PhoneSortable } from "@/features/queue/phone-row";
import { TrackRow } from "@/features/queue/row";
import { Finder } from "@/features/queue/search";
import { usePhone } from "@/shared/hooks/phone";
import type { Track, Plist } from "@/shared/lib/types";
import Cover from "./cover";
import { addSongs, addedNote, dropList, dropSong, editList, makeList, songs } from "./folder";
import Modal from "./modal";

export type ListActions = {
  ready: boolean;
  update: (change: (all: Plist[]) => Plist[]) => void;
  /** Starts these songs in place of the queue. */
  start: (tracks: Track[]) => void;
  startOne: (t: Track) => void;
  add: (tracks: Track[]) => void;
  notify: (msg: string) => void;
};
type Props = ListActions & {
  q: Track[];
  lists: Plist[];
  /** Opens the playlist picker for these songs. */
  save: (tracks: Track[]) => void;
};

export default function Lists({ q, lists, save, ...rest }: Props) {
  const { update, notify } = rest;
  const [name, setName] = useState("");
  // Back keeps the id, so that focus returns to the folder that was open.
  const [at, setAt] = useState({ id: "", open: false });

  const pl = at.open && lists.find((l) => l.id === at.id);
  if (pl) return <OpenList key={pl.id} pl={pl} lists={lists} back={() => setAt({ ...at, open: false })} {...rest} />;

  function open(id: string) {
    notify("");
    setAt({ id, open: true });
  }

  function create(ev: FormEvent) {
    ev.preventDefault();
    if (!name.trim()) return;
    const made = makeList(name);
    update((all) => [...all, made]);
    setName("");
    open(made.id);
  }

  return (
    <div className="panel">
      <form onSubmit={create} className="row">
        <Inp
          value={name}
          onChange={(ev) => setName(ev.target.value)}
          placeholder="New playlist"
          aria-label="New playlist name"
          maxLength={60}
        />
        <Btn type="submit" className="solid" disabled={!name.trim()}>
          Create
        </Btn>
      </form>
      {lists.length ? (
        <ul className="folders">
          {lists.map((l) => (
            <li key={l.id}>
              <button type="button" className="folder" autoFocus={l.id === at.id} onClick={() => open(l.id)}>
                {l.picture ? <img src={l.picture} alt="" /> : <Icn icon={Folder} />}
                <strong>{l.name}</strong>
                <small>{songs(l.tracks.length)}</small>
                <Icn icon={ChevronRight} size={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Name a playlist to start one, then add songs whenever you like.</p>
      )}
      {q.length > 0 && (
        <div className="row">
          <Btn onClick={() => save(q)}>Save queue as playlist</Btn>
        </div>
      )}
      <p className="hint">Playlists open offline. Songs need internet.</p>
    </div>
  );
}

type OpenProps = ListActions & { pl: Plist; lists: Plist[]; back: () => void };

export function OpenList({ pl, lists, back, ready, update, start, startOne, add, notify }: OpenProps) {
  const [name, setName] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const phone = usePhone();

  function rename(ev: FormEvent) {
    ev.preventDefault();
    const label = name?.trim();
    if (!label) return;
    if (label !== pl.name) update((all) => editList(all, pl.id, () => ({ name: label })));
    setName(null);
  }

  function put(tracks: Track[]) {
    update((all) => addSongs(all, pl.id, tracks));
    notify(addedNote(pl, tracks));
  }

  function shift(i: number, to: number) {
    update((all) => editList(all, pl.id, (p) => ({ tracks: move(p.tracks, i, to, -1).list })));
  }

  const drop = (i: number) => update((all) => dropSong(all, pl.id, i));

  return (
    <div className="panel">
      {name === null ? (
        <div className="folder-head">
          <button
            type="button"
            className="tool"
            title="Back to playlists"
            aria-label="Back to playlists"
            autoFocus
            onClick={back}
          >
            <Icn icon={ChevronLeft} />
          </button>
          <Cover pl={pl} lists={lists} update={update} notify={notify} />
          <div className="folder-name">
            <h3 title={pl.name}>{pl.name}</h3>
            <small>{songs(pl.tracks.length)}</small>
          </div>
          <button
            type="button"
            className="tool"
            title="Rename playlist"
            aria-label="Rename playlist"
            onClick={() => setName(pl.name)}
          >
            <Icn icon={Pencil} size={16} />
          </button>
          <button
            type="button"
            className="tool"
            title="Delete playlist"
            aria-label="Delete playlist"
            onClick={() => setAsking(true)}
          >
            <Icn icon={Trash2} size={16} />
          </button>
        </div>
      ) : (
        <form className="row" onSubmit={rename}>
          <Inp
            value={name}
            onChange={(ev) => setName(ev.target.value)}
            onKeyDown={(ev) => ev.key === "Escape" && setName(null)}
            aria-label="Playlist name"
            maxLength={60}
            autoFocus
          />
          <Btn type="submit" className="solid" disabled={!name.trim()}>
            Save
          </Btn>
          <Btn onClick={() => setName(null)}>Cancel</Btn>
        </form>
      )}
      {pl.tracks.length > 0 && (
        <div className="row">
          <Btn className="solid" disabled={!ready} onClick={() => start(pl.tracks)}>
            Start all
          </Btn>
          <Btn onClick={() => add(pl.tracks)}>Add all to queue</Btn>
        </div>
      )}
      <Finder
        label="Find songs for this playlist"
        notify={notify}
        all={(tracks) => (
          <Btn className="solid" onClick={() => put(tracks)}>
            Add all ({tracks.length})
          </Btn>
        )}
      >
        {(t) => (
          <Btn className="solid" onClick={() => put([t])} aria-label={`Add to this playlist: ${t.title}`}>
            Add to this playlist
          </Btn>
        )}
      </Finder>
      {!pl.tracks.length && <p className="hint">No songs yet. Search here, or use Add to playlist on any song.</p>}
      {phone ? (
        <PhoneSortable tracks={pl.tracks} ready={ready} onStart={(i) => startOne(pl.tracks[i])} onMove={shift} onRemove={drop} />
      ) : (
        <ol className="list">
          {pl.tracks.map((t, i) => (
            <li key={t.id + "-" + i}>
              <TrackRow t={t}>
                <Btn disabled={!ready} onClick={() => startOne(t)} aria-label={`Start ${t.title}`}>
                  Start
                </Btn>
                <Btn className="sq" aria-label={"Move up " + t.title} disabled={!i} onClick={() => shift(i, i - 1)}>
                  <Icn icon={ArrowUp} size={16} />
                </Btn>
                <Btn
                  className="sq"
                  aria-label={"Move down " + t.title}
                  disabled={i === pl.tracks.length - 1}
                  onClick={() => shift(i, i + 1)}
                >
                  <Icn icon={ArrowDown} size={16} />
                </Btn>
                <Btn
                  className="sq"
                  aria-label={"Remove " + t.title + " from playlist"}
                  onClick={() => drop(i)}
                >
                  <Icn icon={X} size={16} />
                </Btn>
              </TrackRow>
            </li>
          ))}
        </ol>
      )}
      {asking && (
        <Modal title={`Delete “${pl.name}”?`} onClose={() => setAsking(false)}>
          <p className="hint modal-sub">This can’t be undone. Likes, history and the queue stay as they are.</p>
          <div className="row">
            <Btn
              className="solid"
              onClick={() => {
                update((all) => dropList(all, pl.id));
                notify(`Deleted “${pl.name}”.`);
              }}
            >
              Delete playlist
            </Btn>
            <Btn onClick={() => setAsking(false)}>Keep it</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}

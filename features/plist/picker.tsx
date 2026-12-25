import { useState, type FormEvent } from "react";
import { Check, Folder } from "lucide-react";
import { Btn, Icn, Inp } from "@/shared/ui";
import type { Plist, Track } from "@/shared/lib/types";
import { addSongs, addedNote, makeList, pickNew, songs } from "./folder";
import Modal from "./modal";

type Props = {
  tracks: Track[];
  lists: Plist[];
  update: (change: (all: Plist[]) => Plist[]) => void;
  notify: (msg: string) => void;
  onClose: () => void;
};

/** Asks which playlist gets `tracks`, or makes a new one with them. */
export default function Picker({ tracks, lists, update, notify, onClose }: Props) {
  const [name, setName] = useState("");

  function add(pl: Plist) {
    update((all) => addSongs(all, pl.id, tracks));
    notify(addedNote(pl, tracks));
    onClose();
  }

  function create(ev: FormEvent) {
    ev.preventDefault();
    if (!name.trim()) return;
    const pl = makeList(name, tracks);
    update((all) => [...all, pl]);
    notify(`Created “${pl.name}” with ${songs(pl.tracks.length)}.`);
    onClose();
  }

  return (
    <Modal title="Add to playlist" onClose={onClose}>
      <p className="hint modal-sub">{tracks.length === 1 ? tracks[0].title : songs(tracks.length)}</p>
      {lists.length > 0 && (
        <ul className="folders">
          {lists.map((pl) => {
            const has = pickNew(pl.tracks, tracks).skipped === tracks.length;
            return (
              <li key={pl.id}>
                <button type="button" className="folder" onClick={() => add(pl)}>
                  {pl.picture ? <img src={pl.picture} alt="" /> : <Icn icon={Folder} />}
                  <strong>{pl.name}</strong>
                  <small>{has ? "Already added" : songs(pl.tracks.length)}</small>
                  {has && <Icn icon={Check} size={16} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form className="row" onSubmit={create}>
        <Inp
          value={name}
          onChange={(ev) => setName(ev.target.value)}
          placeholder="New playlist"
          aria-label="New playlist name"
          maxLength={60}
        />
        <Btn type="submit" className="solid" disabled={!name.trim()}>
          Create and add
        </Btn>
      </form>
    </Modal>
  );
}

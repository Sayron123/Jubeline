import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { Btn, Inp, Icn } from "@/shared/ui";
import { move } from "@/features/queue/queue";
import type { Track, Plist } from "@/shared/lib/types";

type Props = {
  q: Track[];
  lists: Plist[];
  ready: boolean;
  update: (change: (all: Plist[]) => Plist[]) => void;
  play: (tracks: Track[]) => void;
  add: (tracks: Track[]) => void;
  notify: (msg: string) => void;
};

export default function Lists({ q, lists, ready, update, play, add, notify }: Props) {
  const [name, setName] = useState("");

  function save(ev: FormEvent) {
    ev.preventDefault();
    const label = name.trim();
    if (!label || !q.length) return;
    const pl = { id: crypto.randomUUID(), name: label, tracks: q, updatedAt: Date.now() };
    update((all) => [...all, pl]);
    setName("");
    notify("Saved “" + label + "”.");
  }

  function change(id: string, edit: (tracks: Track[]) => Track[], deleted = false) {
    const updatedAt = Date.now();
    update((all) => all.map((pl) => (pl.id === id ? { ...pl, tracks: edit(pl.tracks), updatedAt, deleted } : pl)));
  }

  function append(pl: Plist) {
    const have = new Set(pl.tracks.map((t) => t.id));
    const more = q.filter((t) => !have.has(t.id));
    if (more.length) change(pl.id, (tracks) => [...tracks, ...more]);
    notify(more.length ? "Added " + more.length + " to “" + pl.name + "”." : "All songs are already in this playlist.");
  }

  return (
    <div className="panel">
      <form onSubmit={save} className="row">
        <Inp
          value={name}
          onChange={(ev) => setName(ev.target.value)}
          placeholder="Save the queue as…"
          aria-label="Playlist name"
          maxLength={60}
        />
        <Btn type="submit" className="solid" disabled={!q.length || !name.trim()}>
          Save
        </Btn>
      </form>
      {!lists.length && <p className="hint">No playlists yet. Fill the queue, name it, and save.</p>}
      <ul className="list">
        {lists.map((pl) => (
          <li key={pl.id} className="pl">
            <details>
              <summary>
                <strong>{pl.name}</strong> <span className="hint">{pl.tracks.length} songs</span>
              </summary>
              <ol className="list inner">
                {pl.tracks.map((track, i) => (
                  <li key={track.id + "-" + i} className="saved-song">
                    <span title={track.title}>{track.title}</span>
                    <Btn
                      aria-label={"Move up " + track.title}
                      disabled={!i}
                      onClick={() => change(pl.id, (tracks) => move(tracks, i, i - 1, -1).list)}
                    >
                      <Icn icon={ArrowUp} />
                    </Btn>
                    <Btn
                      aria-label={"Move down " + track.title}
                      disabled={i === pl.tracks.length - 1}
                      onClick={() => change(pl.id, (tracks) => move(tracks, i, i + 1, -1).list)}
                    >
                      <Icn icon={ArrowDown} />
                    </Btn>
                    <Btn
                      aria-label={"Remove " + track.title + " from playlist"}
                      onClick={() => change(pl.id, (tracks) => tracks.filter((_, at) => at !== i))}
                    >
                      <Icn icon={X} />
                    </Btn>
                  </li>
                ))}
              </ol>
            </details>
            <div className="row wrap">
              <Btn className="solid" disabled={!ready || !pl.tracks.length} onClick={() => play(pl.tracks)}>
                Play
              </Btn>
              <Btn disabled={!pl.tracks.length} onClick={() => add(pl.tracks)}>
                Add to queue
              </Btn>
              <Btn disabled={!q.length} onClick={() => append(pl)}>
                Add queue here
              </Btn>
              <Btn onClick={() => change(pl.id, () => [], true)}>Delete</Btn>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

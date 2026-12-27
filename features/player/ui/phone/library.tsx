import { useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { History, LayoutGrid, List, ListMusic, Music, Plus, Search, ThumbsUp, UserRoundCheck, X, type LucideIcon } from "lucide-react";
import { makeList, songs } from "@/features/plist/folder";
import { OpenList, type ListActions } from "@/features/plist/lists";
import Modal from "@/features/plist/modal";
import type { Plist } from "@/shared/lib/types";
import { useReducedMotion } from "@/shared/hooks/motion";
import { Btn, Icn, Inp } from "@/shared/ui";
import { Pick } from "@/shared/ui/pick";
import { readShelf, shelve, SORTS, type Shelf, type View } from "../../lib/phone";
import { BackStep } from "../back";
import Tool from "../tool";
import { glide } from "./glide";

const CHIPS = [
  ["playlists", "Playlists"],
  ["likes", "Liked"],
  ["following", "Following"],
  ["history", "History"],
  ["queue", "Queue"],
] as const;

/** The chosen chip can be off to the side on a narrow phone. */
const reveal = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest", inline: "center" });

/** Shows one part of the library. Pressing the chosen one again goes back to all of it. */
export function Chips({ view, onGo }: { view: View; onGo: (view: View) => void }) {
  return (
    <div className="ph-chips" role="group" aria-label="Show in the library">
      {CHIPS.map(([id, name]) => (
        <button key={id} type="button" ref={view === id ? reveal : undefined} aria-pressed={view === id} onClick={() => onGo(view === id ? "library" : id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** Focuses the field once the dialog around it is open. Until then a browser ignores it. */
function focus(el: HTMLInputElement | null) {
  const id = requestAnimationFrame(() => el?.focus());
  return () => cancelAnimationFrame(id);
}

const KEY = "jubeline:library";

function load(): Shelf {
  try {
    return readShelf(localStorage.getItem(KEY));
  } catch {
    return readShelf(null);
  }
}

/** The playlist that is open. Going back keeps the id, so the focus returns to its tile. */
export type Opened = { id: string; open: boolean };

type Props = ListActions & {
  /** Everything, or only the playlists. */
  view: "library" | "playlists";
  lists: Plist[];
  counts: { likes: number; following: number; history: number; queue: number };
  opened: Opened;
  onOpen: (next: Opened) => void;
  onGo: (view: View) => void;
};

export default function PhoneLibrary({ view, lists, counts, opened, onOpen, onGo, ...rest }: Props) {
  const { update, notify } = rest;
  const [shelf, setShelf] = useState(load);
  const [find, setFind] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const tiles = useRef<HTMLUListElement>(null);
  const still = useReducedMotion();

  const list = opened.open && lists.find((l) => l.id === opened.id);
  if (list) {
    const close = () => onOpen({ ...opened, open: false });
    return (
      <div className="ph-enter">
        <BackStep onBack={close} />
        <OpenList key={list.id} pl={list} lists={lists} back={close} {...rest} />
      </div>
    );
  }

  function show(change: Partial<Shelf>) {
    const next = { ...shelf, ...change };
    const play = still ? undefined : glide(tiles.current);
    // Drawn at once, so the tiles' new places can be measured.
    flushSync(() => setShelf(next));
    play?.();
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  }

  function create(ev: FormEvent) {
    ev.preventDefault();
    if (!name?.trim()) return;
    const made = makeList(name);
    update((all) => [...all, made]);
    setName(null);
    notify("");
    onOpen({ id: made.id, open: true });
  }

  const found = shelve(lists, shelf.sort, find ?? "");
  // A search is for playlists, so the fixed tiles step aside.
  const fixed = view === "library" && !find?.trim();

  return (
    <>
      <div className={opened.id ? "ph-shelf ph-enter" : "ph-shelf"}>
        <Pick className="ph-sort" label="Sort playlists" value={shelf.sort} options={[...SORTS]} onChange={(sort) => show({ sort })} />
        <Tool
          name={find === null ? "Find a playlist" : "Close the search"}
          icon={find === null ? Search : X}
          aria-expanded={find !== null}
          onClick={() => setFind(find === null ? "" : null)}
        />
        <div className="ph-views" role="group" aria-label="Show as">
          <Tool name="List" icon={List} aria-pressed={!shelf.grid} onClick={() => show({ grid: false })} />
          <Tool name="Grid" icon={LayoutGrid} aria-pressed={shelf.grid} onClick={() => show({ grid: true })} />
        </div>
      </div>
      {find !== null && (
        <div className="row">
          <Inp type="search" autoFocus value={find} onChange={(ev) => setFind(ev.target.value)} placeholder="Playlist name" aria-label="Find a playlist" />
        </div>
      )}
      <ul ref={tiles} className={"ph-tiles" + (shelf.grid ? "" : " as-list") + (opened.id ? " ph-enter" : "")}>
        {fixed && (
          <>
            <Tile look="liked" icon={ThumbsUp} name="Liked" note={songs(counts.likes)} onClick={() => onGo("likes")} />
            <Tile look="following" icon={UserRoundCheck} name="Following" note={counts.following === 1 ? "1 artist" : `${counts.following} artists`} onClick={() => onGo("following")} />
            <Tile look="history" icon={History} name="History" note={songs(counts.history)} onClick={() => onGo("history")} />
            <Tile look="queue" icon={ListMusic} name="Queue" note={songs(counts.queue)} onClick={() => onGo("queue")} />
          </>
        )}
        {found.map((l) => (
          <Tile
            key={l.id}
            icon={Music}
            cover={l.picture ?? l.tracks.find((t) => t.thumb)?.thumb}
            name={l.name}
            note={songs(l.tracks.length)}
            autoFocus={l.id === opened.id}
            onClick={() => {
              notify("");
              onOpen({ id: l.id, open: true });
            }}
          />
        ))}
      </ul>
      {found.length === 0 && (
        <p className="hint">{find?.trim() ? "No playlist has that name." : "Your playlists show up here. Press New playlist to start one."}</p>
      )}
      <button type="button" className="ph-new" onClick={() => setName("")}>
        <Icn icon={Plus} size={20} />
        New playlist
      </button>
      {name !== null && (
        <Modal title="New playlist" onClose={() => setName(null)}>
          <form className="row" onSubmit={create}>
            <Inp ref={focus} value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Name" aria-label="New playlist name" maxLength={60} />
            <Btn type="submit" className="solid" disabled={!name.trim()}>
              Create
            </Btn>
          </form>
        </Modal>
      )}
    </>
  );
}

type TileProps = { icon: LucideIcon; cover?: string; look?: string; name: string; note: string; autoFocus?: boolean; onClick: () => void };

function Tile({ icon, cover, look = "", name, note, ...button }: TileProps) {
  return (
    <li>
      <button type="button" {...button}>
        <span className={"ph-art " + look}>
          {cover ? <img src={cover} alt="" loading="lazy" decoding="async" /> : <Icn icon={icon} size={34} fill={look === "liked" ? "currentColor" : "none"} />}
        </span>
        <strong>{name}</strong>
        <small>{note}</small>
      </button>
    </li>
  );
}

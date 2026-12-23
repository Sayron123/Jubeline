"use client";

import { useState, type FormEvent } from "react";
import { ListMusic, X } from "lucide-react";
import { Btn, Icn } from "@/shared/ui";
import { songs } from "@/features/plist/folder";
import type { Draft } from "./types";

type Props = {
  draft: Draft;
  /** Saves a new playlist and returns the name it was saved under. Never changes an existing playlist. */
  onSave: (draft: Draft) => string;
};

/** The button that was pressed goes away, so focus moves to the line that replaces the card. Stable, so it runs once. */
const focusOnce = (el: HTMLElement | null) => el?.focus();

type Done = { saved: string; count: number } | "cancelled" | null;

/**
 * A playlist Puff suggests. The user can rename it and remove songs. Nothing is saved until Save is pressed,
 * and each card saves at most once.
 */
export default function PlaylistCard({ draft, onSave }: Props) {
  const [name, setName] = useState(draft.name);
  const [tracks, setTracks] = useState(draft.tracks);
  const [done, setDone] = useState<Done>(null);

  if (done === "cancelled")
    return (
      <p className="plist-card-end" tabIndex={-1} ref={focusOnce}>
        Not saved.
      </p>
    );
  if (done)
    return (
      <p className="plist-card-end" tabIndex={-1} ref={focusOnce}>
        Saved as “{done.saved}” with {songs(done.count)}.
      </p>
    );

  function save(ev: FormEvent) {
    ev.preventDefault();
    const label = name.trim();
    if (!label || !tracks.length) return;
    setDone({ saved: onSave({ name: label, tracks }), count: tracks.length });
  }

  const few = draft.tracks.length < 5;
  return (
    <form className="plist-card" onSubmit={save} aria-label="Suggested playlist">
      <div className="plist-card-head">
        <Icn icon={ListMusic} />
        <input
          className="inp"
          value={name}
          onChange={(ev) => setName(ev.target.value)}
          aria-label="Playlist name"
          maxLength={60}
        />
      </div>
      <p className="plist-card-sub">
        {songs(tracks.length)}
        {few ? " · only a few found" : ""} · not saved yet
      </p>
      <ol className="plist-card-list">
        {tracks.map((t) => (
          <li key={t.id}>
            <span className="plist-card-song">
              <b>{t.title}</b>
              {t.channel && <small>{t.channel}</small>}
            </span>
            <button
              type="button"
              className="chat-btn"
              aria-label={`Remove ${t.title}`}
              title="Remove"
              onClick={(ev) => {
                // Keep keyboard focus nearby: the next song's button, else the one before, else Cancel.
                const li = ev.currentTarget.closest("li");
                const near = (li?.nextElementSibling ?? li?.previousElementSibling)?.querySelector("button");
                (near ?? ev.currentTarget.closest("form")?.querySelector<HTMLButtonElement>(".row .btn:last-child"))?.focus();
                setTracks((all) => all.filter((x) => x.id !== t.id));
              }}
            >
              <Icn icon={X} size={16} />
            </button>
          </li>
        ))}
      </ol>
      <div className="row">
        <Btn type="submit" className="solid" disabled={!name.trim() || !tracks.length}>
          Save
        </Btn>
        <Btn onClick={() => setDone("cancelled")}>Cancel</Btn>
      </div>
    </form>
  );
}

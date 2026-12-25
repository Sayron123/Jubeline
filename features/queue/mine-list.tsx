import { useMemo, type ReactNode } from "react";
import type { Track } from "@/shared/lib/types";
import { mine, type Library } from "./mine";

type Props = Library & {
  query: string;
  row: (t: Track) => ReactNode;
  /** The heading of the YouTube results below, if there are any. */
  next?: string;
};

/** Songs the person already has, above the YouTube results. They show while typing and cost no search. */
export function MineFirst({ query, likes, playlists, history, row, next }: Props) {
  const found = useMemo(() => mine(query, { likes, playlists, history }), [query, likes, playlists, history]);
  return (
    <>
      <p className="sr-only" role="status">
        {found.length > 0 && `${found.length} ${found.length === 1 ? "song" : "songs"} in your library.`}
      </p>
      {found.length > 0 && (
        <section className="mine" aria-label="In your library">
          <h3>In your library</h3>
          <ul className="list">
            {found.map((t) => (
              <li key={t.id}>{row(t)}</li>
            ))}
          </ul>
        </section>
      )}
      {next && found.length > 0 && <h3 className="mine-next">{next}</h3>}
    </>
  );
}

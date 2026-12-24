import { useMemo, type ReactNode } from "react";
import type { Track } from "@/shared/lib/types";
import { mine, type Library } from "./mine";

type Props = Library & {
  query: string;
  row: (t: Track) => ReactNode;
  /** Whether YouTube results follow. They get their own heading when both lists show. */
  results: boolean;
};

/** Songs the person already has, above the YouTube results. They show while typing and cost no search. */
export function MineFirst({ query, likes, playlists, history, row, results }: Props) {
  const found = useMemo(() => mine(query, { likes, playlists, history }), [query, likes, playlists, history]);
  return (
    <>
      <p className="sr-only" role="status">
        {found.length > 0 && `${found.length} in your library.`}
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
      {results && found.length > 0 && <h3 className="mine-next">On YouTube</h3>}
    </>
  );
}

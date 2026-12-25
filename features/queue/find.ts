import { parsePlaylistId, parseVideoId } from "../player/lib/youtube.ts";

const MAX_SHOWN = 48;

/** What a search box text asks for, and what the loader says meanwhile. */
export function plan(q: string) {
  const list = parsePlaylistId(q);
  const vid = list ? null : parseVideoId(q);
  if (list) return { url: `/api/playlist?list=${encodeURIComponent(list)}`, kind: "playlist" as const, label: "Opening the link…" };
  if (vid) return { url: `/api/video?v=${encodeURIComponent(vid)}`, kind: "video" as const, label: "Opening the link…" };
  // By code point, so an emoji is never cut in half.
  const chars = Array.from(q);
  const label = chars.length > MAX_SHOWN ? `Searching for “${chars.slice(0, MAX_SHOWN).join("").trimEnd()}…”` : `Searching for “${q}”…`;
  return { url: `/api/search?q=${encodeURIComponent(q)}`, kind: "search" as const, label };
}

/** The loader stays invisible this long, so a fast answer never shows it. The same delay is in `.seeking` in styles/player.css. */
export const SHOW_AFTER = 150;
export const MIN_SHOWN = 400;

/** How much longer to keep an answer back after `ms`, so that a loader that has appeared does not just flash. */
export const holdFor = (ms: number) => (ms <= SHOW_AFTER ? 0 : Math.max(0, SHOW_AFTER + MIN_SHOWN - ms));

/** Names what the results are for: the field may already say something else. */
export const headingOf = (kind: "search" | "playlist" | "video", query: string) =>
  kind === "search" ? `On YouTube: “${query}”` : "From your link";

export const foundText = (n: number) => (n === 0 ? "" : `${n} ${n === 1 ? "song" : "songs"} found.`);

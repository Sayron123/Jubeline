/* What the phone layout shows, and when. No browser code, so it can be tested. The parts are in ../ui/phone. */
import type { Plist } from "@/shared/lib/types";

/** The tabs of the PC layout. */
export type Tab = "search" | "queue" | "playlists" | "likes" | "history" | "puff" | "account";
/** Everything the player can show. Home and the library's overview are only on phones. */
export type View = Tab | "home" | "library";
/** A page of the phone layout. The library holds four of the views. */
export type Page = "home" | "search" | "library" | "puff" | "account";

/** The tab a PC shows for a view, so that a window made wider goes on where it was. */
export const tabOf = (view: View): Tab => (view === "home" ? "search" : view === "library" ? "playlists" : view);

export const pageOf = (view: View): Page =>
  view === "queue" || view === "playlists" || view === "likes" || view === "history" ? "library" : view;

/**
 * The parts of the phone layout around a page.
 * @param started - the YouTube player is there: a song plays, loads or is paused
 * @param track - a song is chosen, which can be left from the last visit
 * @returns `video`: the player or, on Home, the picture in its place. `mini`: the small bar with the song.
 */
export const partsOf = (view: View, started: boolean, track: boolean) => ({
  video: started || view === "home",
  mini: track && view !== "home",
});

/** YouTube's smallest allowed player, in CSS pixels, each way. */
export const VIDEO_MIN = 200;

type Box = { left: number; top: number; right: number; bottom: number };

/** Whether enough of the video is inside the part of the page that can be seen. Half a pixel may be lost to rounding. */
export function fits(video: Box, page: Box): boolean {
  const width = Math.min(video.right, page.right) - Math.max(video.left, page.left);
  const height = Math.min(video.bottom, page.bottom) - Math.max(video.top, page.top);
  return width >= VIDEO_MIN - 0.5 && height >= VIDEO_MIN - 0.5;
}

/**
 * Where pop-ups may go so that they don't cover the video.
 * @returns the space to leave free at the top and at the left, in pixels from the page's corner
 */
export function clearOf(video: Box | null, page: Box): { top: number; left: number } {
  if (!video) return { top: 0, left: 0 };
  // Held sideways, the page sits beside the video.
  const beside = page.right - video.right > 100;
  return beside ? { top: 0, left: video.right - page.left } : { top: video.bottom - page.top, left: 0 };
}

/**
 * Music never plays from a video that has no room, for example under the keyboard of a phone held sideways. The song
 * pauses, and goes on when the room is back.
 * @param held - this rule paused the song
 * @param floating - the video is in the Android app's floating window. There the song goes on only when the app is
 *   opened again, so pinching the window smaller and larger never makes it flicker.
 */
export function onRoom(room: boolean, { sounding, held, floating = false }: { sounding: boolean; held: boolean; floating?: boolean }) {
  if (!room && sounding) return { step: "pause", held: true } as const;
  if (room && held && !floating) return { step: "resume", held: false } as const;
  return { step: "none", held } as const;
}

export const SORTS = [
  { id: "recent", name: "Recent" },
  { id: "name", name: "Name" },
  { id: "songs", name: "Most songs" },
] as const;
export type Shelf = { grid: boolean; sort: (typeof SORTS)[number]["id"] };

/** How the library was last shown, from local storage. Anything unknown gives the default. */
export function readShelf(raw: string | null): Shelf {
  let saved: Partial<Shelf> | null = null;
  try {
    saved = JSON.parse(raw ?? "null");
  } catch {}
  return { grid: saved?.grid !== false, sort: SORTS.find((s) => s.id === saved?.sort)?.id ?? "recent" };
}

/** The playlists whose name holds `find`, in the chosen order. */
export function shelve(lists: Plist[], sort: Shelf["sort"], find = ""): Plist[] {
  const word = find.trim().toLowerCase();
  const byName = (a: Plist, b: Plist) => a.name.localeCompare(b.name, undefined, { numeric: true });
  return lists
    .filter((l) => l.name.toLowerCase().includes(word))
    .sort((a, b) =>
      sort === "name"
        ? byName(a, b)
        : sort === "songs"
          ? b.tracks.length - a.tracks.length || byName(a, b)
          : (b.updatedAt ?? 0) - (a.updatedAt ?? 0),
    );
}

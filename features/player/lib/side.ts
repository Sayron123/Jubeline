/*
 * The website's sidebar on a PC or tablet: open with names, or icons only. It also says when the video goes above the
 * page, as an open sidebar can take the room beside it. No browser code, so it can be tested. ../hooks/side.ts connects
 * it to the page, and styles/web.css draws it.
 */

/** Where the choice is kept, on this device only. */
export const KEY = "jubeline:sidebar";

/** From this width on, the sidebar is open until somebody closes it. */
const WIDE = 1100;
/** Lower windows have too little room for a page below the video, so it stays beside it for as long as that is usable. */
const SHORT = 600;

export type Room = { width: number; height: number };
export type Layout = {
  /** The sidebar shows names, not only icons. */
  open: boolean;
  /** The video lies above the page, with the song beside it. */
  stacked: boolean;
};

/**
 * The layout for a window that is at least 750px wide.
 * @param choice - open or closed as somebody chose it, or null when nobody did
 */
export function arrange({ width, height }: Room, choice: boolean | null): Layout {
  const open = choice ?? width >= WIDE;
  // The narrowest window where a video of 356 by 200 and a usable page still fit beside the sidebar.
  const beside = height < SHORT ? (open ? 868 : 0) : open ? 960 : 900;
  return { open, stacked: width < beside };
}

/**
 * The saved choice, read once. Storage that is missing, broken or holds something else means that nobody chose. A choice
 * that can't be saved still holds until the page is closed.
 * @param store - gives the storage. It may throw, as reading `localStorage` does when a browser blocks it.
 */
export function makeSide(store: () => Pick<Storage, "getItem" | "setItem">) {
  let choice: boolean | null | undefined;

  function get() {
    if (choice === undefined) {
      try {
        const saved = store().getItem(KEY);
        choice = saved === "open" ? true : saved === "closed" ? false : null;
      } catch {
        choice = null;
      }
    }
    return choice;
  }

  function set(open: boolean) {
    choice = open;
    try {
      store().setItem(KEY, open ? "open" : "closed");
    } catch {}
  }

  return { get, set };
}

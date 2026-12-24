/*
 * The video's two sizes: as each layout draws it, or small. Small is YouTube's smallest allowed player, so the song's
 * cover and buttons get the room. Either way the video plays in sight. No browser code, so it can be tested.
 * ../hooks/size.ts connects it to the page, and styles/size.css draws it.
 */

/** Where the choice is kept, on this device only. */
export const KEY = "jubeline:video";

/** What `offersSmall` needs to know. */
type Place = {
  /** The YouTube player is on the page. Before that there is only a cover. */
  video: boolean;
  /** The desktop app's mini player, which is all video already. */
  mini: boolean;
};

/** Whether the choice applies here: the button shows, and the chosen size is drawn. */
export const offersSmall = ({ video, mini }: Place) => video && !mini;

/**
 * The choice, read once from storage. Storage that is missing, broken or holds something else means the normal size. A
 * choice that can't be saved still holds until the page is closed.
 * @param store - gives the storage. It may throw, as reading `localStorage` does when a browser blocks it.
 */
export function makeChoice(store: () => Pick<Storage, "getItem" | "setItem">) {
  let small: boolean | undefined;
  const fans = new Set<() => void>();

  function isSmall() {
    if (small === undefined) {
      try {
        small = store().getItem(KEY) === "small";
      } catch {
        small = false;
      }
    }
    return small;
  }

  function toggle() {
    small = !isSmall();
    try {
      store().setItem(KEY, small ? "small" : "normal");
    } catch {}
    for (const fan of fans) fan();
  }

  function subscribe(fan: () => void) {
    fans.add(fan);
    return () => void fans.delete(fan);
  }

  return { isSmall, toggle, subscribe };
}

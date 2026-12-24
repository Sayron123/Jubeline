const DONE = "jubeline:youtube-key-gone";

/**
 * Deletes a YouTube key that a version up to 0.6.0 saved on this device.
 *
 * @param secure - deletes it from the desktop's secure store, null elsewhere. It runs until it has worked once,
 * because the system may ask the person each time.
 */
export async function dropYouTubeKey(
  store: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  secure: (() => Promise<void>) | null,
): Promise<void> {
  try {
    store.removeItem("jubeline:key:youtube");
    if (!secure || store.getItem(DONE)) return;
    await secure();
    store.setItem(DONE, "1");
  } catch {}
}

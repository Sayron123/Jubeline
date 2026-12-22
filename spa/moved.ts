import { desktop, invoke } from "@/features/dev/bridge";

const DONE = "jubeline:moved";

/**
 * Brings over the queue, library, settings and sign-in that desktop versions before the bundled UI
 * stored under the hosted site's origin. Runs before the first render and succeeds once per install.
 *
 * If the site can't be reached it changes nothing and tries again on the next start. The old data then
 * wins over what the app saved meanwhile, because that session had no server to search or sync with.
 */
export async function bringOldData() {
  try {
    if (!desktop() || localStorage.getItem(DONE)) return;
    const old = JSON.parse(await invoke<string>("old_data")) as Record<string, string>;
    for (const [name, value] of Object.entries(old)) localStorage.setItem(name, value);
    localStorage.setItem(DONE, "1");
  } catch {}
}

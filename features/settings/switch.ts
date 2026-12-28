/*
 * Switching accounts. The old account stays signed in until another sign-in succeeds, so everything that
 * removes its local data waits in here until then. The mark lives in sessionStorage because Google and
 * GitHub sign-in leaves the page, and it must not reach other tabs.
 */
import { forget, PICTURES } from "../player/lib/storage.ts";
import { clearPast } from "../queue/past.ts";
import { cacheKey } from "./cfg.ts";

const MARK = "jubeline:switch";
const LIBRARY = "jubeline:v1";
/** The value of OWNER_KEY in features/plist/use-sync.ts, which Node tests can't import. */
const OWNER = "jubeline:sync-owner";

/** The parts of a Supabase session used here. */
type Session = { access_token: string; user: { id: string } };
/** `saved`: the old account's library as uploaded, as a hash. Empty when the upload failed. */
type Mark = { from: string; token: string; saved: string };

const listeners = new Set<() => void>();

/** Subscribe for useSyncExternalStore. Pair it with readMark. */
export function onSwitch(changed: () => void) {
  listeners.add(changed);
  return () => void listeners.delete(changed);
}

/** The raw mark, or null when no switch is under way in this tab. */
export function readMark(): string | null {
  try {
    return sessionStorage.getItem(MARK);
  } catch {
    return null;
  }
}

function parse(raw: string | null): Mark | null {
  try {
    const { from, token, saved } = JSON.parse(raw ?? "null");
    if ([from, token, saved].every((val) => typeof val === "string")) return { from, token, saved };
  } catch {}
  return null;
}

/** Supabase keeps this id when it refreshes a token and changes it on every sign-in. */
function sessionId(token: string): unknown {
  try {
    return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).session_id;
  } catch {
    return undefined;
  }
}

/** Tells two versions of a library apart. Not for security. */
function hash(text: string) {
  let sum = 5381;
  for (let i = 0; i < text.length; i++) sum = (sum * 33 + text.charCodeAt(i)) | 0;
  return `${text.length}:${sum}`;
}

/** An account's library as saved on this device, with its pictures. */
const saved = (id: string) => (localStorage.getItem(LIBRARY + ":" + id) ?? "") + (localStorage.getItem(PICTURES + ":" + id) ?? "");

/**
 * Removes one account's data from this device. Other accounts and the guest library stay.
 *
 * @param removeLibrary - false when some of the library exists only on this device
 */
export function clearLocal(id: string, removeLibrary: boolean) {
  try {
    localStorage.removeItem(cacheKey(id));
    clearPast(id);
    if (!removeLibrary) return;
    forget(id);
    if (localStorage.getItem(OWNER) === id) {
      localStorage.removeItem(LIBRARY);
      localStorage.removeItem(OWNER);
    }
  } catch {}
}

/**
 * Remembers who is switching. Nothing is removed and the session is not touched.
 *
 * @param uploaded - whether the whole library reached the server
 * @returns false when the browser blocks storage, so the switch can't start
 */
export function startSwitch(ses: Session, uploaded: boolean): boolean {
  try {
    const mark: Mark = { from: ses.user.id, token: ses.access_token, saved: uploaded ? hash(saved(ses.user.id)) : "" };
    sessionStorage.setItem(MARK, JSON.stringify(mark));
  } catch {
    return false;
  }
  listeners.forEach((run) => run());
  return true;
}

export function cancelSwitch() {
  try {
    sessionStorage.removeItem(MARK);
  } catch {}
  listeners.forEach((run) => run());
}

/**
 * Whether the person still has to pick an account.
 *
 * @param raw - from readMark()
 * @param ses - the current session, or null when signed out
 * @returns true while the session is still the one that started the switch. Any new sign-in ends that,
 *   the same account included.
 */
export function choosing(raw: string | null, ses: Session | null): boolean {
  const mark = parse(raw);
  if (!mark || !ses) return false;
  return mark.from === ses.user.id && sessionId(mark.token) === sessionId(ses.access_token);
}

/**
 * Ends the switch after a sign-in, and removes the old account's local data if a different account signed in.
 * A library that changed after its upload stays under the old account's own key, so nothing is lost.
 *
 * @param id - the account that is signed in now
 * @returns the old session's token, to end that session on the server, or null when there was no switch
 */
export function finishSwitch(id: string): string | null {
  const mark = parse(readMark());
  cancelSwitch();
  if (!mark) return null;
  if (mark.from !== id) {
    let uploaded = false;
    try {
      uploaded = mark.saved === hash(saved(mark.from));
    } catch {}
    clearLocal(mark.from, uploaded);
  }
  return mark.token;
}

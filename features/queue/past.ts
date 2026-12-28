import { plain } from "./mine.ts";

/*
 * What a person searched for, newest first. It stays on this device, apart for each account, and is never sent.
 * React reads the saved text with useSyncExternalStore, because a list would be a new one on every read.
 */

const KEY = "jubeline:searches";
export const MOST = 30;
/** The longest search the server takes. */
const LONGEST = 100;

const keyOf = (id?: string) => (id ? KEY + ":" + id : KEY);
const same = (a: string, b: string) => plain(a) === plain(b);
const watchers = new Set<() => void>();

export function watchPast(tell: () => void) {
  watchers.add(tell);
  window.addEventListener("storage", tell); // another tab
  return () => {
    watchers.delete(tell);
    window.removeEventListener("storage", tell);
  };
}

/** The saved text, for useSyncExternalStore. Null when there is none or the browser blocks storage. */
export function rawPast(id?: string): string | null {
  try {
    return localStorage.getItem(keyOf(id));
  } catch {
    return null;
  }
}

export function readPast(raw: string | null): string[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.filter((t): t is string => typeof t === "string" && !!t.trim() && t.length <= LONGEST).slice(0, MOST);
  } catch {
    return [];
  }
}

function write(list: string[], id?: string) {
  try {
    if (list.length) localStorage.setItem(keyOf(id), JSON.stringify(list.slice(0, MOST)));
    else localStorage.removeItem(keyOf(id));
  } catch {}
  watchers.forEach((tell) => tell());
}

const others = (text: string, id?: string) => readPast(rawPast(id)).filter((t) => !same(t, text));

/** Puts a search first. The same words with other capitals or accents are one search. */
export function addPast(text: string, id?: string) {
  const words = text.trim().replace(/\s+/g, " ");
  if (words && words.length <= LONGEST) write([words, ...others(words, id)], id);
}

export const dropPast = (text: string, id?: string) => write(others(text, id), id);

export const clearPast = (id?: string) => write([], id);

/** A guest's searches go to the account they sign in with, as their library does. An account with its own keeps those. */
export function adoptPast(id: string) {
  const guest = readPast(rawPast());
  if (!guest.length || rawPast(id) !== null) return;
  write(guest, id);
  if (rawPast(id) !== null) clearPast();
}

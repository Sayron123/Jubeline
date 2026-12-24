import { useSyncExternalStore } from "react";
import { replaceAddress } from "@/shared/lib/address";
import { isPairHash, parseCode } from "./code";

type Entry = {
  /** The code from the link that opened this page, or "". */
  code: string;
  /** The person asked for the code form, also when a PC is already connected. */
  open: boolean;
};

const CLOSED: Entry = { code: "", open: false };
let entry = CLOSED;
const watchers = new Set<() => void>();

function set(next: Entry) {
  entry = next;
  watchers.forEach((tell) => tell());
}

/** Takes the code out of the address, so it does not stay in the address bar, the history or a shared link. */
function read() {
  if (!isPairHash(location.hash)) return;
  const code = parseCode(location.hash) ?? "";
  replaceAddress(location.pathname + location.search);
  set({ code, open: true });
}

function watch(tell: () => void) {
  watchers.add(tell);
  read();
  window.addEventListener("hashchange", read); // scanning again while the page is open
  return () => {
    watchers.delete(tell);
    window.removeEventListener("hashchange", read);
  };
}

export const openCodeForm = () => set({ code: "", open: true });
export const closeCodeForm = () => set(CLOSED);

export const useCodeForm = () =>
  useSyncExternalStore(
    watch,
    () => entry,
    () => CLOSED,
  );

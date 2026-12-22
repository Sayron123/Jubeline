import { useSyncExternalStore } from "react";
import { isPairHash, parseCode } from "./code";

/** The code from the link that opened this page. */
let scanned = "";
const watchers = new Set<() => void>();

/** Takes the code out of the address, so it does not stay in the address bar, the history or a shared link. */
function read() {
  if (!isPairHash(location.hash)) return;
  scanned = parseCode(location.hash) ?? "";
  history.replaceState(null, "", location.pathname + location.search);
  watchers.forEach((tell) => tell());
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

export function forgetScan() {
  scanned = "";
  watchers.forEach((tell) => tell());
}

/** The code from a scanned link, or "". */
export const useScan = () =>
  useSyncExternalStore(
    watch,
    () => scanned,
    () => "",
  );

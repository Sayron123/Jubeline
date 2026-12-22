"use client";

import { useCallback, useSyncExternalStore } from "react";
import { loadManifest, loadUpload } from "./prefs";

type Art = {
  /** The Rive characters listed in public/mascots/manifest.json. */
  skins: Awaited<ReturnType<typeof loadManifest>>;
  /** The Rive file the user picked. `at` changes with every new file. */
  upload: { buf: ArrayBuffer; name: string; at: number } | null;
};

const none: Art = { skins: [], upload: null };
let art = none;
let version = 0;
let turn = 0;
let stale = false;
const listeners = new Set<() => void>();

/** Reads the art again. Keeps the upload that is playing unless the file changed, because a new object restarts it. */
async function refresh(replaced: boolean) {
  const mine = ++turn;
  stale ||= replaced;
  const [skins, file] = await Promise.all([loadManifest(), loadUpload()]);
  if (mine !== turn) return; // a newer read is on its way
  const old = art.upload;
  const same = !stale && old && file && old.name === file.name && old.buf.byteLength === file.buf.byteLength;
  art = { skins, upload: same ? old : file && { ...file, at: ++version } };
  stale = false;
  for (const tell of listeners) tell();
}

const changed = () => void refresh(true);

function subscribe(tell: () => void) {
  const first = !listeners.size;
  if (first) window.addEventListener("jubeline:mas", changed);
  listeners.add(tell);
  void refresh(first); // nothing was listening, so the file may be another one by now
  return () => {
    listeners.delete(tell);
    if (!listeners.size) window.removeEventListener("jubeline:mas", changed);
  };
}

/** The Rive characters and the uploaded file. Reads them again when `skin` changes, as another tab may have saved a file. */
export function useArt(skin: string) {
  const watch = useCallback((tell: () => void) => subscribe(tell), [skin]);
  return useSyncExternalStore(
    watch,
    () => art,
    () => none,
  );
}

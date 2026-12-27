"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mergeFollows } from "@/features/follow/follow";
import { fetchFollows, pushFollows } from "@/features/follow/sync";
import { historyKey, historyToSend, historyWaits, mergeHistory, mergeLikes, mergePlaylists } from "./merge";
import { getSupabase } from "@/features/auth/supabase";
import { putPictures } from "./picture";
import { fetchPictures, fetchStamps, pushPicture, stale, unsent, type Stamps } from "./picture-sync";
import { dropHistory, fetchRemote, pushHistory, pushLikes, pushPlaylists } from "./sync";
import type { SyncStatus } from "./words";
import { isOnline, logProblem, problemOf } from "@/shared/lib/problem";
import type { Follow, HistoryItem, Like, Plist } from "@/shared/lib/types";

export type { SyncStatus };

type Library = { playlists: Plist[]; likes: Like[]; history: HistoryItem[]; follows: Follow[] };

type Opts = {
  userId: string | null;

  hydrated: boolean;
  library: Library;

  apply: (merged: Library) => void;

  /** Changes the playlists as they are by then. */
  update: (change: (all: Plist[]) => Plist[]) => void;
};

export const OWNER_KEY = "jubeline:sync-owner";
const TIMEOUT_MS = 10_000;
/** Pictures are larger, and nothing waits for them. */
const PICTURE_TIMEOUT_MS = 30_000;
const withTimeout = <T,>(p: Promise<T>, ms = TIMEOUT_MS): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new DOMException("No answer in time", "TimeoutError")), ms))]);

/** Logs a failed sync and says which kind it was. */
function failure(err: unknown): SyncStatus {
  logProblem("sync", err);
  return problemOf(err, isOnline());
}

export function useSync({ userId, hydrated, library, apply, update }: Opts) {
  const [status, setStatus] = useState<SyncStatus>("off");
  const lib = useRef(library);
  lib.current = library;
  const applyRef = useRef(apply);
  applyRef.current = apply;

  const pushedPl = useRef(new Map<string, number>());
  const pushedLk = useRef(new Map<string, number>());
  /** What the server has, with when each song was last checked: a song with newer details is sent again. */
  const pushedHist = useRef(new Map<string, number>());
  /** Null while the server's database has no place for followed artists, or could not give them. They stay here then. */
  const pushedFo = useRef<Map<string, number> | null>(null);
  /** Videos made for kids. The server may still have plays of them, uploaded before that was known. */
  const kids = useRef(new Set<string>());
  /** The pictures on the server: null while its database can't hold any, undefined until asked after a pull. */
  const pictures = useRef<Stamps | null | undefined>(undefined);
  const sending = useRef<Promise<boolean> | null>(null);
  const loading = useRef(false);
  const pulled = useRef<string | null>(null);
  const busy = useRef(false);
  const lastPull = useRef(0);

  const pushLibrary = useCallback(async (): Promise<boolean> => {
    const sb = getSupabase();
    if (!sb || !userId || pulled.current !== userId || busy.current) return false;
    const { playlists, likes, history, follows } = lib.current;
    const pl = playlists.filter((p) => !pushedPl.current.has(p.id) || (pushedPl.current.get(p.id) as number) < (p.updatedAt ?? 0));
    const lk = likes.filter((l) => !pushedLk.current.has(l.track.id) || (pushedLk.current.get(l.track.id) as number) < l.updatedAt);
    const hs = historyToSend(history, pushedHist.current);
    const there = pushedFo.current;
    const fo = there ? follows.filter((f) => (there.get(f.id) ?? -1) < f.updatedAt) : [];
    if (pl.length + lk.length + hs.length + fo.length === 0) return true;
    busy.current = true;
    setStatus("syncing");
    try {
      await withTimeout(Promise.all([pushPlaylists(sb, pl), pushLikes(sb, lk), pushHistory(sb, hs), pushFollows(sb, fo)]));
      for (const p of pl) pushedPl.current.set(p.id, p.updatedAt ?? 0);
      for (const l of lk) pushedLk.current.set(l.track.id, l.updatedAt);
      for (const h of hs) pushedHist.current.set(historyKey(h), h.track.checked ?? 0);
      for (const f of fo) there?.set(f.id, f.updatedAt);
      setStatus("synced");
      return true;
    } catch (err) {
      setStatus(failure(err));
      return false;
    } finally {
      busy.current = false;
    }
  }, [userId]);

  /** False when a picture is only on this device, so that signing out leaves it there. */
  const sendPictures = useCallback(async (): Promise<boolean> => {
    const sb = getSupabase();
    if (!sb || !userId) return false;
    try {
      if (pictures.current === undefined) {
        const stamps = await withTimeout(fetchStamps(sb));
        if (pulled.current !== userId) return false;
        pictures.current = stamps;
      }
      const all = lib.current.playlists;
      // A playlist that is not on the server yet can't take a picture.
      for (const p of unsent(all.filter((p) => pushedPl.current.has(p.id)), pictures.current)) {
        if (!(await withTimeout(pushPicture(sb, p), PICTURE_TIMEOUT_MS))) pictures.current = null;
        if (!pictures.current || pulled.current !== userId) return false;
        pictures.current.set(p.id, p.pictureAt ?? 0);
      }
      return pictures.current !== null || !all.some((p) => p.picture);
    } catch (err) {
      setStatus(failure(err));
      return false;
    }
  }, [userId]);

  /** Songs first. Pictures follow on their own, so that neither a slow nor a failed one holds up the songs. */
  const pushPending = useCallback(async (): Promise<boolean> => {
    if (!(await pushLibrary())) return false;
    while (sending.current) await sending.current;
    sending.current = sendPictures();
    const sent = await sending.current;
    sending.current = null;
    return sent;
  }, [pushLibrary, sendPictures]);

  /** Signing out waits for this, so it gives up on a slow upload; what is left stays on this device. */
  const flush = useCallback(
    () =>
      withTimeout(pushPending())
        .then((sent) => sent && !historyWaits(lib.current.history, pushedHist.current) && (!!pushedFo.current || !lib.current.follows.length))
        .catch(() => false),
    [pushPending],
  );

  /** Deletes the plays of videos made for kids from the account. If that fails, the next sync tries again. */
  const forgetKids = useCallback(
    (ids: string[]) => {
      ids.forEach((id) => kids.current.add(id));
      const sb = getSupabase();
      if (sb && userId && ids.length) void dropHistory(sb, ids).catch((err) => logProblem("history", err));
    },
    [userId],
  );

  const loadPictures = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId || loading.current) return;
    loading.current = true;
    try {
      for (const ids of stale(lib.current.playlists, pictures.current)) {
        const got = await withTimeout(fetchPictures(sb, ids), PICTURE_TIMEOUT_MS);
        if (pulled.current !== userId) return;
        update((all) => putPictures(all, got));
      }
    } catch (err) {
      setStatus(failure(err));
    } finally {
      loading.current = false;
    }
  }, [userId, update]);

  const pull = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId || !hydrated || busy.current) return;
    busy.current = true;
    setStatus("syncing");
    try {
      const [remote, follows] = await withTimeout(
        Promise.all([
          fetchRemote(sb),
          fetchFollows(sb).catch((err) => {
            logProblem("follows", err);
            return null;
          }),
        ]),
      );
      // The merge below hides these plays, so only here can they still be found and deleted.
      const left = remote.history.filter((h) => h.track.kids || kids.current.has(h.track.id));
      forgetKids([...new Set(left.map((h) => h.track.id))]);

      const cur = lib.current;
      const merged: Library = {
        playlists: mergePlaylists(cur.playlists, remote.playlists),
        likes: mergeLikes(cur.likes, remote.likes),
        history: mergeHistory(cur.history, remote.history.filter((h) => !kids.current.has(h.track.id))),
        follows: follows ? mergeFollows(cur.follows, follows) : cur.follows,
      };

      pushedPl.current = new Map(remote.playlists.map((p) => [p.id, p.updatedAt ?? 0]));
      pushedLk.current = new Map(remote.likes.map((l) => [l.track.id, l.updatedAt]));
      pushedHist.current = new Map(remote.history.map((h) => [historyKey(h), h.track.checked ?? 0]));
      pushedFo.current = follows && new Map(follows.map((f) => [f.id, f.updatedAt]));
      pictures.current = undefined;
      pulled.current = userId;

      lastPull.current = Date.now();
      lib.current = merged;
      applyRef.current(merged);
      setStatus("synced");
    } catch (err) {
      setStatus(failure(err));
    } finally {
      busy.current = false;
    }
    void pushPending().then(loadPictures);
  }, [userId, hydrated, pushPending, loadPictures, forgetKids]);

  useEffect(() => {
    if (!userId) {
      pulled.current = null;
      setStatus("off");
      return;
    }
    if (hydrated) void pull();
  }, [userId, hydrated, pull]);

  useEffect(() => {
    if (!userId || !hydrated) return;
    const t = setTimeout(() => void pushPending(), 1500);
    return () => clearTimeout(t);
  }, [userId, hydrated, library.playlists, library.likes, library.history, library.follows, pushPending]);

  useEffect(() => {
    if (!userId) return;
    const retry = () => {
      if (pulled.current !== userId || Date.now() - lastPull.current > 60_000) void pull();
      else void pushPending();
    };
    const onVis = () => document.visibilityState === "visible" && retry();
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVis);
    const iv = setInterval(retry, 60_000);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(iv);
    };
  }, [userId, pull, pushPending]);

  return { status, syncNow: pull, flush, forgetKids };
}

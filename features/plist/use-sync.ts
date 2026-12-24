"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mergeHistory, mergeLikes, mergePlaylists } from "./merge";
import { getSupabase } from "@/features/auth/supabase";
import { fetchRemote, pushHistory, pushLikes, pushPlaylists } from "./sync";
import type { SyncStatus } from "./words";
import { isOnline, logProblem, problemOf } from "@/shared/lib/problem";
import type { HistoryItem, Like, Plist } from "@/shared/lib/types";

export type { SyncStatus };

type Library = { playlists: Plist[]; likes: Like[]; history: HistoryItem[] };

type Opts = {
  userId: string | null;

  hydrated: boolean;
  library: Library;

  apply: (merged: Library) => void;
};

const hkey = (h: HistoryItem) => `${h.track.id}@${h.at}`;
export const OWNER_KEY = "jubeline:sync-owner";
const TIMEOUT_MS = 10_000;
const withTimeout = <T,>(p: Promise<T>): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new DOMException("No answer in time", "TimeoutError")), TIMEOUT_MS))]);

/** Logs a failed sync and says which kind it was. */
function failure(err: unknown): SyncStatus {
  logProblem("sync", err);
  return problemOf(err, isOnline());
}

export function useSync({ userId, hydrated, library, apply }: Opts) {
  const [status, setStatus] = useState<SyncStatus>("off");
  const lib = useRef(library);
  lib.current = library;
  const applyRef = useRef(apply);
  applyRef.current = apply;

  const pushedPl = useRef(new Map<string, number>());
  const pushedLk = useRef(new Map<string, number>());
  /** What the server has, with when each song was last checked: a song with newer details is sent again. */
  const pushedHist = useRef(new Map<string, number>());
  const pulled = useRef<string | null>(null);
  const busy = useRef(false);
  const lastPull = useRef(0);

  const pushPending = useCallback(async (): Promise<boolean> => {
    const sb = getSupabase();
    if (!sb || !userId || pulled.current !== userId || busy.current) return false;
    const { playlists, likes, history } = lib.current;
    const pl = playlists.filter((p) => !pushedPl.current.has(p.id) || (pushedPl.current.get(p.id) as number) < (p.updatedAt ?? 0));
    const lk = likes.filter((l) => !pushedLk.current.has(l.track.id) || (pushedLk.current.get(l.track.id) as number) < l.updatedAt);
    const hs = history.filter((h) => (pushedHist.current.get(hkey(h)) ?? -1) < (h.track.checked ?? 0));
    if (pl.length + lk.length + hs.length === 0) return true;
    busy.current = true;
    setStatus("syncing");
    try {
      await withTimeout(Promise.all([pushPlaylists(sb, pl), pushLikes(sb, lk), pushHistory(sb, hs)]));
      for (const p of pl) pushedPl.current.set(p.id, p.updatedAt ?? 0);
      for (const l of lk) pushedLk.current.set(l.track.id, l.updatedAt);
      for (const h of hs) pushedHist.current.set(hkey(h), h.track.checked ?? 0);
      setStatus("synced");
      return true;
    } catch (err) {
      setStatus(failure(err));
      return false;
    } finally {
      busy.current = false;
    }
  }, [userId]);

  const pull = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId || !hydrated || busy.current) return;
    busy.current = true;
    setStatus("syncing");
    try {
      const remote = await withTimeout(fetchRemote(sb));

      const cur = lib.current;
      const merged: Library = {
        playlists: mergePlaylists(cur.playlists, remote.playlists),
        likes: mergeLikes(cur.likes, remote.likes),
        history: mergeHistory(cur.history, remote.history),
      };

      pushedPl.current = new Map(remote.playlists.map((p) => [p.id, p.updatedAt ?? 0]));
      pushedLk.current = new Map(remote.likes.map((l) => [l.track.id, l.updatedAt]));
      pushedHist.current = new Map(remote.history.map((h) => [hkey(h), h.track.checked ?? 0]));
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
    void pushPending();
  }, [userId, hydrated, pushPending]);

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
  }, [userId, hydrated, library.playlists, library.likes, library.history, pushPending]);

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

  return { status, syncNow: pull, flush: pushPending };
}
